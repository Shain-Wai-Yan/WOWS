'use server';

import mongoose from 'mongoose';
import { connectToDatabase } from '@/database/mongoose';
import { IndicatorTemplate } from '@/database/models/indicatorTemplate.model';
import { getSessionUserId } from '@/lib/better-auth/session';
import { withWritePermit } from '@/database/backup-gate';

export interface IndicatorTemplateItem {
  id: string;
  name: string;
  templateData: Record<string, unknown>;
  studyCount: number;
  studyNames: string[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Fetches all saved indicator templates for the authenticated user from MongoDB.
 */
export async function getUserIndicatorTemplates(): Promise<{
  success: boolean;
  templates: IndicatorTemplateItem[];
  error?: string;
  isAuthenticated: boolean;
}> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { success: false, error: 'Unauthorized', isAuthenticated: false, templates: [] };
  }

  try {
    await connectToDatabase();
    const docs = await IndicatorTemplate.find({ userId })
      .sort({ updatedAt: -1 })
      .lean();

    const templates: IndicatorTemplateItem[] = docs.map((doc) => ({
      id: String(doc._id),
      name: doc.name,
      templateData: doc.templateData as Record<string, unknown>,
      studyCount: doc.studyCount ?? 0,
      studyNames: doc.studyNames ?? [],
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
    }));

    return { success: true, isAuthenticated: true, templates };
  } catch (err: unknown) {
    console.error('[IndicatorTemplate] Failed to fetch templates from MongoDB:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to fetch templates',
      isAuthenticated: true,
      templates: [],
    };
  }
}

/**
 * Saves a new indicator template in MongoDB for the authenticated user.
 * Rejects with requiresAuth: true if the user is not authenticated.
 */
export async function saveUserIndicatorTemplate(input: {
  name: string;
  templateData: Record<string, unknown>;
  studyCount?: number;
  studyNames?: string[];
}): Promise<{
  success: boolean;
  template?: IndicatorTemplateItem;
  error?: string;
  requiresAuth?: boolean;
}> {
  const userId = await getSessionUserId();
  if (!userId) {
    return {
      success: false,
      error: 'Please sign up or sign in to save indicator templates.',
      requiresAuth: true,
    };
  }

  const trimmedName = (input.name || '').trim().slice(0, 120);
  if (!trimmedName) {
    return { success: false, error: 'Template name cannot be empty.' };
  }

  if (!input.templateData || typeof input.templateData !== 'object') {
    return { success: false, error: 'Invalid indicator template data.' };
  }

  try {
    if (JSON.stringify(input.templateData).length > 256 * 1024) {
      return { success: false, error: 'Template data exceeds maximum allowable size (256 KB).' };
    }
  } catch {
    return { success: false, error: 'Template data could not be serialized.' };
  }

  try {
    await connectToDatabase();

    const existingCount = await IndicatorTemplate.countDocuments({ userId });
    if (existingCount >= 30) {
      return {
        success: false,
        error: 'Maximum template limit (30) reached. Please delete an older template first.',
      };
    }

    const createdDoc = await withWritePermit('indicator-template.create', async () => {
      const doc = await IndicatorTemplate.create({
        userId,
        name: trimmedName,
        templateData: input.templateData,
        studyCount: typeof input.studyCount === 'number' ? input.studyCount : 0,
        studyNames: Array.isArray(input.studyNames) ? input.studyNames.slice(0, 30) : [],
      });
      return doc.toObject();
    });

    return {
      success: true,
      template: {
        id: createdDoc._id.toString(),
        name: createdDoc.name,
        templateData: createdDoc.templateData,
        studyCount: createdDoc.studyCount ?? 0,
        studyNames: createdDoc.studyNames ?? [],
        createdAt: createdDoc.createdAt ? new Date(createdDoc.createdAt).toISOString() : new Date().toISOString(),
        updatedAt: createdDoc.updatedAt ? new Date(createdDoc.updatedAt).toISOString() : new Date().toISOString(),
      },
    };
  } catch (err: unknown) {
    console.error('[IndicatorTemplate] Failed to save template to MongoDB:', err);
    return { success: false, error: err instanceof Error ? err.message : 'Failed to save template to database.' };
  }
}

/**
 * Deletes an indicator template from MongoDB for the authenticated user.
 */
export async function deleteUserIndicatorTemplate(id: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { success: false, error: 'Unauthorized.' };
  }

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return { success: false, error: 'Invalid template ID.' };
  }

  try {
    await connectToDatabase();
    await withWritePermit('indicator-template.delete', async () => {
      await IndicatorTemplate.deleteOne({ _id: id, userId });
    });
    return { success: true };
  } catch (err: unknown) {
    console.error('[IndicatorTemplate] Failed to delete template from MongoDB:', err);
    return { success: false, error: err instanceof Error ? err.message : 'Failed to delete template.' };
  }
}
