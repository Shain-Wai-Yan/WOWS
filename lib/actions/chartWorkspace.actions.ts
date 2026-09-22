'use server';

import { connectToDatabase } from '../../database/mongoose.ts';
import { ChartWorkspaceModel } from '../../database/models/chartWorkspace.model.ts';
import { getSessionUserId } from '../better-auth/session.ts';
import { BACKUP_MAINTENANCE_MESSAGE, isBackupWriteBlockedError, withWritePermit } from '../../database/backup-gate.ts';
import { validateChartWorkspaceState, type ChartWorkspace, type ChartWorkspaceState } from '../chart-workspaces.ts';

type Result<T> = { success: true; data: T } | { success: false; error: string; conflict?: ChartWorkspace };
const cleanName = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 60) : '';

interface WorkspaceDocument {
  _id: unknown;
  name: string;
  revision: number;
  state: ChartWorkspaceState;
  createdAt: Date | string;
  updatedAt: Date | string;
}

const dto = (document: WorkspaceDocument): ChartWorkspace => ({
  id: String(document._id), name: document.name, revision: document.revision,
  schemaVersion: 1, state: document.state,
  createdAt: new Date(document.createdAt).toISOString(), updatedAt: new Date(document.updatedAt).toISOString(),
});

export async function listChartWorkspaces(): Promise<ChartWorkspace[]> {
  const userId = await getSessionUserId();
  if (!userId) return [];
  await connectToDatabase();
  return (await ChartWorkspaceModel.find({ userId }).sort({ updatedAt: -1 }).limit(50).lean()).map(dto);
}

export async function createChartWorkspace(nameInput: string, state: ChartWorkspaceState): Promise<Result<ChartWorkspace>> {
  const userId = await getSessionUserId();
  if (!userId) return { success: false, error: 'Sign in to save cloud workspaces.' };
  const name = cleanName(nameInput);
  if (!name || !validateChartWorkspaceState(state)) return { success: false, error: 'Enter a valid workspace name and chart state.' };
  try {
    await connectToDatabase();
    const count = await ChartWorkspaceModel.countDocuments({ userId });
    if (count >= 50) return { success: false, error: 'You can save up to 50 cloud workspaces.' };
    const created = await withWritePermit('chart-workspace.create', () => ChartWorkspaceModel.create({ userId, name, state, revision: 1, schemaVersion: 1, createdAt: new Date(), updatedAt: new Date() }));
    return { success: true, data: dto(created) };
  } catch (error: unknown) {
    if (isBackupWriteBlockedError(error)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) return { success: false, error: 'A workspace with this name already exists.' };
    return { success: false, error: 'Could not create the workspace.' };
  }
}

export async function saveChartWorkspace(id: string, revision: number, state: ChartWorkspaceState): Promise<Result<ChartWorkspace>> {
  const userId = await getSessionUserId();
  if (!userId) return { success: false, error: 'Sign in to save cloud workspaces.' };
  if (!validateChartWorkspaceState(state) || !Number.isInteger(revision) || revision < 1) return { success: false, error: 'Invalid workspace state.' };
  try {
    await connectToDatabase();
    const updated = await withWritePermit('chart-workspace.save', () => ChartWorkspaceModel.findOneAndUpdate(
      { _id: id, userId, revision }, { $set: { state, updatedAt: new Date() }, $inc: { revision: 1 } }, { new: true },
    ));
    if (updated) return { success: true, data: dto(updated) };
    const current = await ChartWorkspaceModel.findOne({ _id: id, userId }).lean();
    return current ? { success: false, error: 'This workspace changed on another device.', conflict: dto(current) } : { success: false, error: 'Workspace not found.' };
  } catch (error) {
    if (isBackupWriteBlockedError(error)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    return { success: false, error: 'Could not save the workspace.' };
  }
}

export async function renameChartWorkspace(id: string, revision: number, nameInput: string): Promise<Result<ChartWorkspace>> {
  const userId = await getSessionUserId();
  const name = cleanName(nameInput);
  if (!userId || !name || !Number.isInteger(revision) || revision < 1) return { success: false, error: userId ? 'Enter a valid workspace name.' : 'Sign in to manage workspaces.' };
  try {
    await connectToDatabase();
    const updated = await withWritePermit('chart-workspace.rename', () => ChartWorkspaceModel.findOneAndUpdate({ _id: id, userId, revision }, { $set: { name, updatedAt: new Date() }, $inc: { revision: 1 } }, { new: true }));
    if (updated) return { success: true, data: dto(updated) };
    const current = await ChartWorkspaceModel.findOne({ _id: id, userId }).lean();
    return current ? { success: false, error: 'This workspace changed on another device.', conflict: dto(current) } : { success: false, error: 'Workspace not found.' };
  } catch (error: unknown) {
    if (isBackupWriteBlockedError(error)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) return { success: false, error: 'A workspace with this name already exists.' };
    return { success: false, error: 'Could not rename the workspace.' };
  }
}

export async function deleteChartWorkspace(id: string): Promise<Result<null>> {
  const userId = await getSessionUserId();
  if (!userId) return { success: false, error: 'Sign in to manage workspaces.' };
  try {
    await connectToDatabase();
    const result = await withWritePermit('chart-workspace.delete', () => ChartWorkspaceModel.deleteOne({ _id: id, userId }));
    return result.deletedCount === 1 ? { success: true, data: null } : { success: false, error: 'Workspace not found.' };
  } catch (error) {
    if (isBackupWriteBlockedError(error)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    return { success: false, error: 'Could not delete the workspace.' };
  }
}
