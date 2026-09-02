'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { getAuth } from '../../lib/better-auth/auth.ts';
import { connectToDatabase } from '../../database/mongoose.ts';
import { Watchlist } from '../../database/models/watchlist.model.ts';
import { PriceAlertModel } from '../../database/models/alert.model.ts';
import { ConversationModel } from '../../database/models/conversation.model.ts';
import {
  PaperAccountModel,
  PaperPositionModel,
  PaperOrderModel,
  PaperTradeModel,
  PaperEquityPointModel,
} from '../../database/models/paperTrading.model.ts';
import { PaperWorkModel } from '../../database/models/paperWork.model.ts';
import { setDailyDigestOptOut, userIdFilter } from '../../lib/user-store.ts';
import { z } from 'zod';
import { BACKUP_MAINTENANCE_MESSAGE, guardedDb, isBackupWriteBlockedError, withWritePermit } from '../../database/backup-gate.ts';
import { recordAccountDeletion } from '../../lib/observability/store.ts';

const ProfileSchema = z.object({
  name: z.string().trim().min(1).max(120),
  country: z.string().max(100),
  investmentGoals: z.string().max(500),
  riskTolerance: z.string().max(200),
  preferredIndustry: z.string().max(200),
});

/**
 * Account-level reads and writes for the settings page.
 *
 * Same shape as the other action modules here: resolve the session first, then
 * act. Nothing in this file trusts the middleware to have done it.
 */

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  /**
   * All optional. Accounts created before these fields were persisted have
   * none of them, so every consumer has to handle a missing value rather than
   * assume the sign-up form filled it in.
   */
  country?: string;
  investmentGoals?: string;
  riskTolerance?: string;
  preferredIndustry?: string;
  dailyDigestOptOut: boolean;
};

type ActionResult = { success: boolean; error?: string };

export async function getProfile(): Promise<UserProfile | null> {
  try {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session?.user) return null;

    const user = session.user as typeof session.user & Partial<UserProfile>;

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      country: user.country || undefined,
      investmentGoals: user.investmentGoals || undefined,
      riskTolerance: user.riskTolerance || undefined,
      preferredIndustry: user.preferredIndustry || undefined,
      dailyDigestOptOut: user.dailyDigestOptOut === true,
    };
  } catch (err) {
    console.error('getProfile error:', err);
    return null;
  }
}

export async function updateProfile(input: unknown): Promise<ActionResult> {
  try {
    const auth = await getAuth();
    const requestHeaders = await headers();
    const session = await auth.api.getSession({ headers: requestHeaders });

    if (!session?.user) return { success: false, error: 'Not authenticated' };

    const parsed = ProfileSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: 'Please check your profile details.' };

    await withWritePermit('profile.update', () => auth.api.updateUser({
      headers: requestHeaders,
      body: {
        name: parsed.data.name,
        country: parsed.data.country,
        investmentGoals: parsed.data.investmentGoals,
        riskTolerance: parsed.data.riskTolerance,
        preferredIndustry: parsed.data.preferredIndustry,
      },
    }));

    revalidatePath('/settings');
    return { success: true };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    console.error('updateProfile error:', err);
    return { success: false, error: 'Could not save your profile. Please try again.' };
  }
}

export async function updateEmailPreferences(dailyDigestOptOut: boolean): Promise<ActionResult> {
  try {
    const auth = await getAuth();
    const requestHeaders = await headers();
    const session = await auth.api.getSession({ headers: requestHeaders });

    if (!session?.user) return { success: false, error: 'Not authenticated' };

    // Written straight to the collection rather than through `updateUser`: the
    // field is declared `input: false` (it is not a sign-up answer), and the
    // unsubscribe link has to set the same flag with no session, so both paths
    // share `setDailyDigestOptOut` instead of diverging.
    await withWritePermit('profile.email-preferences', () => setDailyDigestOptOut(session.user.id, dailyDigestOptOut));

    revalidatePath('/settings');
    return { success: true };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    console.error('updateEmailPreferences error:', err);
    return { success: false, error: 'Could not save your email preferences.' };
  }
}

export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<ActionResult> {
  try {
    const auth = await getAuth();
    const requestHeaders = await headers();
    const session = await auth.api.getSession({ headers: requestHeaders });

    if (!session?.user) return { success: false, error: 'Not authenticated' };

    if (!input.newPassword || input.newPassword.length < 8) {
      return { success: false, error: 'New password must be at least 8 characters.' };
    }

    await withWritePermit('profile.change-password', () => auth.api.changePassword({
      headers: requestHeaders,
      body: {
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
        // Changing a password is the standard moment to invalidate anything
        // else holding a session — if the reason for the change is that
        // someone else got in, leaving their session alive defeats the point.
        revokeOtherSessions: true,
      },
    }));

    return { success: true };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    console.error('changePassword error:', err);
    // Better Auth throws on a wrong current password; don't leak which part failed.
    return { success: false, error: 'Could not change your password. Check your current password and try again.' };
  }
}

/**
 * Deletes the account and everything belonging to it.
 *
 * The cascade is the point. Better Auth only knows about its own user, session
 * and account documents — every collection this app added is keyed by `userId`
 * and would otherwise be orphaned. Orphaned paper-trading rows are not merely
 * untidy: the always-on paper worker processes users with open orders or
 * positions and would keep processing a deleted account forever.
 */
export async function deleteAccount(): Promise<ActionResult> {
  try {
    const auth = await getAuth();
    const requestHeaders = await headers();
    const session = await auth.api.getSession({ headers: requestHeaders });

    if (!session?.user) return { success: false, error: 'Not authenticated' };

    const userId = session.user.id;
    const mongoose = await connectToDatabase();
    const rawDb = mongoose.connection.db;
    if (!rawDb) throw new Error('MongoDB connection not found');
    const db = guardedDb(rawDb);

    // Keep the whole cascade under one permit: a backup must not start after
    // app-owned rows were deleted but before Better Auth rows are removed.
    await withWritePermit('profile.delete-account', async () => {
      // Persist the anonymous deletion count before the user and every
      // user-owned row disappear. The observability write shares this permit,
      // so a backup cannot capture only half of the cascade.
      const deletionRecorded = await recordAccountDeletion(userId);
      if (!deletionRecorded) throw new Error('Account deletion accounting could not be persisted');
      await Promise.all([
        Watchlist.deleteMany({ userId }),
        PriceAlertModel.deleteMany({ userId }),
        PaperAccountModel.deleteMany({ userId }),
        PaperPositionModel.deleteMany({ userId }),
        PaperOrderModel.deleteMany({ userId }),
        PaperTradeModel.deleteMany({ userId }),
        PaperEquityPointModel.deleteMany({ userId }),
        PaperWorkModel.deleteMany({ userId }),
        ConversationModel.deleteMany({ userId }),
      ]);
      await Promise.all([
        db.collection('session').deleteMany({ userId }),
        db.collection('account').deleteMany({ userId }),
      ]);
      await db.collection('user').deleteOne(await userIdFilter(userId));
    });

    return { success: true };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    console.error('deleteAccount error:', err);
    return { success: false, error: 'Could not delete your account. Please try again.' };
  }
}
