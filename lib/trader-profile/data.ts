import 'server-only';

import { cache } from 'react';
import { connectToDatabase } from '../../database/mongoose.ts';
import { PaperAccountModel, PaperTradeModel } from '../../database/models/paperTrading.model.ts';
import { TraderProfileModel } from '../../database/models/traderProfile.model.ts';
import { userIdFilter } from '../user-store.ts';
import * as orderEngine from '../paper-trading/order-engine.ts';
import type {
  LeaderboardEntry,
  OwnerTraderProfileSettings,
  PortfolioSnapshot,
  PublicTraderAggregates,
  TraderInsigniaId,
  TraderProfileData,
  TraderThemeColor,
} from '../paper-trading/types.ts';
import { computeGamifiedStats } from './gamification.ts';
import { normalizePublicTraderId } from './identity.ts';

type StoredProfile = {
  userId: string;
  publicId: string;
  bio?: string;
  insignia: TraderInsigniaId;
  theme: TraderThemeColor;
  isPublic: boolean;
};

function publicAggregates(snapshot: PortfolioSnapshot): PublicTraderAggregates {
  const stats = snapshot.stats;
  const qualifiedTradeCount = Math.max(0, (stats?.wins ?? 0) + (stats?.losses ?? 0));
  const positions = snapshot.valuation?.positions ?? [];
  return {
    winRate: qualifiedTradeCount >= 5 ? stats?.winRate ?? null : null,
    profitFactor: qualifiedTradeCount >= 5 && Number.isFinite(stats?.profitFactor) ? stats?.profitFactor ?? null : null,
    maxDrawdownPercent: qualifiedTradeCount >= 5 ? snapshot.drawdown?.maxDrawdownPercent ?? null : null,
    qualifiedTradeCount,
    allocationDiversity: positions.length ? Math.min(100, new Set(positions.map((position) => position.assetType)).size * 25 + Math.min(50, positions.length * 10)) : 0,
  };
}

function publicCurve(snapshot: PortfolioSnapshot) {
  return snapshot.equityCurve.filter((point) => Number.isFinite(point.t) && Number.isFinite(point.equity));
}

async function winStreaksFor(userIds: string[]): Promise<Map<string, number>> {
  const streaks = await Promise.all(userIds.map(async (userId) => {
    const outcomes = await PaperTradeModel.find({
      userId,
      realizedPnl: { $ne: 0 },
    }).sort({ executedAt: -1 }).limit(50).select('realizedPnl').lean();
    let streak = 0;
    for (const outcome of outcomes) {
      if (Number(outcome.realizedPnl) > 0) streak += 1;
      else break;
    }
    return [userId, streak] as const;
  }));
  return new Map(streaks);
}

async function userMeta(userId: string): Promise<{ name: string; avatarUrl?: string; joinedDate?: string } | null> {
  const mongoose = await connectToDatabase();
  const db = mongoose.connection.db;
  if (!db) return null;
  const user = await db.collection('user').findOne(await userIdFilter(userId), { projection: { name: 1, image: 1, createdAt: 1 } });
  if (!user) return null;
  return {
    name: typeof user.name === 'string' && user.name.trim() ? user.name : 'Trader',
    avatarUrl: typeof user.image === 'string' ? user.image : undefined,
    joinedDate: user.createdAt ? new Date(user.createdAt).toISOString().slice(0, 10) : undefined,
  };
}

export async function getPublicLeaderboard(viewerUserId: string | null): Promise<LeaderboardEntry[]> {
  const ranked = await orderEngine.getLeaderboard(viewerUserId);
  if (!ranked.length) return [];
  const profiles = await TraderProfileModel.find({ userId: { $in: ranked.map((row) => row.userId) } })
    .select('userId publicId bio insignia theme isPublic').lean();
  const byUser = new Map(profiles.map((profile) => [String(profile.userId), profile as unknown as StoredProfile]));
  const winStreakByUser = await winStreaksFor(ranked.map((row) => row.userId));

  return ranked.map((row) => {
    const profile = byUser.get(row.userId);
    // Historical accounts predate the profile collection. Absence therefore
    // means the documented public defaults, never an implicit privacy opt-out.
    const visible = profile?.isPublic !== false;
    return {
      rank: row.rank,
      name: visible || row.userId === viewerUserId ? row.name : 'Anonymous Trader',
      equity: row.equity,
      totalReturnPercent: row.totalReturnPercent,
      isCurrentUser: row.userId === viewerUserId,
      publicId: visible ? profile?.publicId : undefined,
      profileVisible: visible,
      winStreak: winStreakByUser.get(row.userId) ?? 0,
      customInsignia: visible ? profile?.insignia ?? 'cyber-shield' : 'cyber-shield',
      customBio: visible ? profile?.bio : undefined,
      customThemeColor: visible ? profile?.theme ?? 'emerald' : 'emerald',
    };
  });
}

type LoadedPublicTraderProfile = {
  ownerUserId: string;
  profile: TraderProfileData;
};

const loadPublicTraderProfile = cache(async (publicIdInput: string): Promise<LoadedPublicTraderProfile | null> => {
  const publicId = normalizePublicTraderId(publicIdInput);
  if (!publicId) return null;

  const stored = await TraderProfileModel.findOne({ publicId, isPublic: true }).lean() as unknown as StoredProfile | null;
  if (!stored) return null;

  const account = await PaperAccountModel.findOne({ userId: stored.userId }).select('startingCash').lean();
  if (!account) return null;

  const [meta, snapshot, leaderboard] = await Promise.all([
    userMeta(stored.userId),
    orderEngine.buildSnapshot(stored.userId),
    orderEngine.getLeaderboard(null, 10_000),
  ]);

  if (!meta) return null;
  const row = leaderboard.find((entry) => entry.userId === stored.userId);
  if (!row) return null;

  const aggregates = publicAggregates(snapshot);
  const gamified = computeGamifiedStats({
    rank: row.rank,
    totalReturnPercent: row.totalReturnPercent,
    snapshot,
  });

  return {
    ownerUserId: stored.userId,
    profile: {
      publicId,
      name: meta.name,
      avatarUrl: meta.avatarUrl,
      joinedDate: meta.joinedDate,
      rank: row.rank,
      totalTraders: leaderboard.length,
      equity: row.equity,
      startingCash: Number(account.startingCash),
      totalReturnPercent: row.totalReturnPercent,
      isCurrentUser: false,
      performanceCurve: publicCurve(snapshot),
      aggregates,
      gamified,
      snapshot: {
        ...snapshot,
        openOrders: [],
        recentlyFilledOrders: [],
        fxRates: {},
      },
      customInsignia: stored.insignia,
      customBio: stored.bio,
      customThemeColor: stored.theme,
    },
  };
});

export async function getPublicTraderProfile(
  publicIdInput: string,
  viewerUserId: string | null,
): Promise<TraderProfileData | null> {
  const loaded = await loadPublicTraderProfile(publicIdInput);
  if (!loaded) return null;
  return {
    ...loaded.profile,
    isCurrentUser: viewerUserId === loaded.ownerUserId,
  };
}

export async function getOwnerTraderProfileSettings(userId: string): Promise<OwnerTraderProfileSettings | null> {
  const profile = await TraderProfileModel.findOne({ userId }).lean() as unknown as StoredProfile | null;
  if (!profile) return null;
  return { publicId: profile.publicId, bio: profile.bio ?? '', insignia: profile.insignia, theme: profile.theme, isPublic: profile.isPublic };
}

export function comparisonFromSnapshot(snapshot: PortfolioSnapshot) {
  return {
    equity: snapshot.valuation?.equity ?? 100_000,
    totalReturnPercent: snapshot.valuation?.totalReturnPercent ?? 0,
    aggregates: publicAggregates(snapshot),
  };
}
