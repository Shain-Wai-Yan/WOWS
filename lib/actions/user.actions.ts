'use server';

import {connectToDatabase} from "../../database/mongoose.ts";
import {userIdFilter} from "../../lib/user-store.ts";

/**
 * Resolves user ids to name and email in one query.
 *
 * The alert cron holds a batch of triggered alerts and needs somewhere to send
 * each one; looking each user up individually would put a round trip per alert
 * on top of the quote fetches the sweep already made.
 */
export const getUserContactsByIds = async (
    userIds: string[]
): Promise<Record<string, { email: string; name: string }>> => {
    const unique = Array.from(new Set(userIds.filter(Boolean)));
    if (unique.length === 0) return {};

    try {
        const mongoose = await connectToDatabase();
        const db = mongoose.connection.db;
        if (!db) throw new Error('Mongoose connection not connected');

        const filters = await Promise.all(unique.map((id) => userIdFilter(id)));

        const users = await db.collection('user')
            .find({ $or: filters }, { projection: { _id: 1, id: 1, email: 1, name: 1 } })
            .toArray();

        const contacts: Record<string, { email: string; name: string }> = {};
        for (const user of users) {
            if (!user.email) continue;
            // Key under both, since callers hold whichever form the document
            // they came from happened to carry.
            const contact = { email: String(user.email), name: String(user.name ?? '') };
            if (user.id) contacts[String(user.id)] = contact;
            if (user._id) contacts[String(user._id)] = contact;
        }

        return contacts;
    } catch (e) {
        console.error('Error fetching user contacts:', e);
        return {};
    }
}

export const getAllUsersForNewsEmail = async () => {
    try {
        const mongoose = await connectToDatabase();
        const db = mongoose.connection.db;
        if(!db) throw new Error('Mongoose connection not connected');

        const users = await db.collection('user').find(
            {
                email: { $exists: true, $ne: null },
                // Absent on every account created before the flag existed, so
                // match on "not true" rather than `false` — `{ $ne: true }`
                // keeps those users subscribed, which is the status quo.
                dailyDigestOptOut: { $ne: true },
            },
            { projection: { _id: 1, id: 1, email: 1, name: 1 }}
        ).toArray();

        return users.filter((user) => user.email && user.name).map((user) => ({
            id: user.id || user._id?.toString() || '',
            email: user.email,
            name: user.name
        }))
    } catch (e) {
        console.error('Error fetching users for news email:', e)
        return []
    }
}
