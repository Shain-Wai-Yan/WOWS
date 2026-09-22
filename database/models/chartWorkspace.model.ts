import mongoose, { type Document, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';
import type { ChartWorkspaceState } from '../../lib/chart-workspaces.ts';

const { Schema, model, models } = mongoose;

export interface ChartWorkspaceDocument extends Document {
  userId: string;
  name: string;
  revision: number;
  schemaVersion: 1;
  state: ChartWorkspaceState;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ChartWorkspaceDocument>({
  userId: { type: String, required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 60 },
  revision: { type: Number, required: true, default: 1 },
  schemaVersion: { type: Number, required: true, default: 1 },
  state: { type: Schema.Types.Mixed, required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { timestamps: false });

schema.plugin(backupWriteGuardPlugin);
schema.index({ userId: 1, name: 1 }, { unique: true });
schema.index({ userId: 1, updatedAt: -1 });

export const ChartWorkspaceModel: Model<ChartWorkspaceDocument> =
  (models?.ChartWorkspace as Model<ChartWorkspaceDocument>) || model<ChartWorkspaceDocument>('ChartWorkspace', schema);
