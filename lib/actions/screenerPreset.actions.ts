'use server';

import { connectToDatabase } from '../../database/mongoose.ts';
import { ScreenerPresetModel } from '../../database/models/screenerPreset.model.ts';
import { getSessionUserId } from '../better-auth/session.ts';
import { withWritePermit } from '../../database/backup-gate.ts';

export interface ScreenerPreset { id: string; name: string; filters: { query: string; rsiMax: number; relationship: string; sort: string } }
const VALID_RELATIONSHIPS = new Set(['all', 'above-50-200', 'above-50', 'below-50-200', 'mixed', 'unavailable']);
const VALID_SORTS = new Set(['symbol', 'name', 'price', 'change', 'changePercent', 'volume', 'relativeVolume', 'rsi14', 'sma50', 'sma200', 'distanceFrom52WeekHigh', 'distanceFrom52WeekLow', 'marketCap', 'peRatio', 'eps', 'epsGrowthYoY', 'dividendYield', 'sector', 'exchange', 'currency', 'perf1W', 'perf1M', 'perf3M', 'perf6M', 'perf1Y', 'volatility', 'technicalRating', 'completedThrough', 'freshness']);
const validFilters = (value: unknown): value is ScreenerPreset['filters'] => {
  if (!value || typeof value !== 'object') return false;
  const filters = value as Partial<ScreenerPreset['filters']>;
  return typeof filters.query === 'string' && filters.query.length <= 200
    && typeof filters.rsiMax === 'number' && Number.isFinite(filters.rsiMax) && filters.rsiMax >= 0 && filters.rsiMax <= 100
    && typeof filters.relationship === 'string' && VALID_RELATIONSHIPS.has(filters.relationship)
    && typeof filters.sort === 'string' && VALID_SORTS.has(filters.sort);
};

export async function listScreenerPresets(): Promise<ScreenerPreset[]> {
  const userId = await getSessionUserId(); if (!userId) return [];
  await connectToDatabase();
  const rows = await ScreenerPresetModel.find({ userId }).sort({ updatedAt: -1 }).lean();
  return rows.map(row => ({ id: String(row._id), name: row.name, filters: row.filters }));
}
export async function saveScreenerPreset(nameInput: string, filters: ScreenerPreset['filters']): Promise<{ success: boolean; error?: string }> {
  const userId = await getSessionUserId(); const name = typeof nameInput === 'string' ? nameInput.trim().slice(0, 60) : '';
  if (!userId || !name || !validFilters(filters)) return { success: false, error: 'Invalid preset.' };
  try {
    await connectToDatabase();
    await withWritePermit('screener-preset.save', () => ScreenerPresetModel.updateOne({ userId, name }, { $set: { filters, schemaVersion: 1, updatedAt: new Date() }, $setOnInsert: { userId, name, createdAt: new Date() } }, { upsert: true }));
    return { success: true };
  } catch { return { success: false, error: 'Could not save preset.' }; }
}
export async function deleteScreenerPreset(id: string): Promise<{ success: boolean }> {
  const userId = await getSessionUserId(); if (!userId || typeof id !== 'string' || !/^[a-f\d]{24}$/i.test(id)) return { success: false };
  try {
    await connectToDatabase();
    const result = await withWritePermit('screener-preset.delete', () => ScreenerPresetModel.deleteOne({ _id: id, userId }));
    return { success: result.deletedCount === 1 };
  } catch { return { success: false }; }
}
