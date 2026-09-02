'use server';

import { headers } from 'next/headers';
import { getAuth } from '../../lib/better-auth/auth.ts';
import { connectToDatabase } from '../../database/mongoose.ts';
import { ConversationModel, type ConversationMessage } from '../../database/models/conversation.model.ts';
import { boundMessages, deriveTitle, type StoredMessage } from '../../lib/conversations/format.ts';
import { BACKUP_MAINTENANCE_MESSAGE, isBackupWriteBlockedError, withWritePermit } from '../../database/backup-gate.ts';

/**
 * Session-resolving wrappers for Schema Ai chat history.
 *
 * Same shape as `lib/actions/alerts.actions.ts`: a private `requireUserId`, a
 * safe empty return when signed out rather than a thrown error, and every
 * mutation scoped `{ _id, userId }` so a guessed id from another account
 * matches nothing.
 *
 * No `revalidatePath` anywhere in this file. The analyst page renders no
 * conversation data on the server — the sidebar hydrates after mount — so
 * revalidating would re-run the route for nothing.
 */

/** How many conversations the sidebar lists. Older ones are kept, not shown. */
const LIST_LIMIT = 50;

async function requireUserId(): Promise<string | null> {
  try {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });
    return session?.user?.id ?? null;
  } catch (err) {
    console.error('conversations auth error:', err);
    return null;
  }
}

export interface ConversationSummary {
  id: string;
  title: string;
  messageCount: number;
  updatedAt: string;
}

/**
 * The sidebar list.
 *
 * Projects away `messages` deliberately — the whole point of a list is that it
 * is cheap, and shipping every conversation's full transcript to render a
 * column of titles would be the most expensive thing on the page.
 */
export async function listConversations(): Promise<ConversationSummary[]> {
  const userId = await requireUserId();
  if (!userId) return [];

  try {
    await connectToDatabase();
    const docs = await ConversationModel.find({ userId })
      .sort({ updatedAt: -1 })
      .limit(LIST_LIMIT)
      .select('title messages updatedAt')
      .lean();

    return docs.map((d) => ({
      id: String(d._id),
      title: d.title,
      messageCount: d.messages?.length ?? 0,
      updatedAt: new Date(d.updatedAt).toISOString(),
    }));
  } catch (err) {
    console.error('listConversations error:', err);
    return [];
  }
}

/** One conversation's messages, or null if it is not this user's. */
export async function loadConversation(conversationId: string): Promise<ConversationMessage[] | null> {
  const userId = await requireUserId();
  if (!userId) return null;

  try {
    await connectToDatabase();
    const doc = await ConversationModel.findOne({ _id: conversationId, userId }).select('messages').lean();
    if (!doc) return null;
    return (doc.messages ?? []).map((m) => ({
      role: m.role,
      content: m.content,
      ...(m.thought ? { thought: m.thought } : {}),
    }));
  } catch {
    // A malformed id is a CastError, not a server fault. Same answer as an id
    // belonging to someone else, which is also the honest one.
    return null;
  }
}

/**
 * Create or update a conversation, returning the id to keep using.
 *
 * Called once per completed turn, writing the whole message array each time.
 * That is deliberate: it is a single small document, and an append-only design
 * would still need the full array to enforce `boundMessages`. Re-saving is
 * idempotent, so a retry after a flaky response cannot duplicate a turn.
 *
 * The title is derived once, from the first user message, and never rewritten —
 * a title that changed under you as the conversation went on would make the
 * sidebar unrecognisable.
 */
export async function saveConversation(input: {
  conversationId?: string | null;
  messages: StoredMessage[];
}): Promise<{ success: true; id: string } | { success: false; error: string }> {
  const userId = await requireUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };

  const messages = boundMessages(input.messages ?? []);
  if (messages.length === 0) return { success: false, error: 'Nothing to save' };

  try {
    await connectToDatabase();
    const now = new Date();

    if (input.conversationId) {
      const result = await withWritePermit('conversation.update', () => ConversationModel.updateOne(
        { _id: input.conversationId, userId },
        { $set: { messages, updatedAt: now } },
      ));
      // A missing match means the conversation was deleted in another tab. Fall
      // through and create a fresh one rather than silently dropping the turn.
      if (result.matchedCount > 0) return { success: true, id: input.conversationId };
    }

    const title = deriveTitle(messages.find((m) => m.role === 'user')?.content);
    const created = await withWritePermit('conversation.create', () => ConversationModel.create({
      userId,
      title,
      messages,
      createdAt: now,
      updatedAt: now,
    }));
    return { success: true, id: String(created._id) };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    console.error('saveConversation error:', err);
    return { success: false, error: 'Failed to save conversation' };
  }
}

export async function deleteConversation(
  conversationId: string,
): Promise<{ success: boolean; error?: string }> {
  const userId = await requireUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };

  try {
    await connectToDatabase();
    const result = await withWritePermit('conversation.delete', () => ConversationModel.deleteOne({ _id: conversationId, userId }));
    if (result.deletedCount === 0) return { success: false, error: 'Conversation not found' };
    return { success: true };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    return { success: false, error: 'Conversation not found' };
  }
}
