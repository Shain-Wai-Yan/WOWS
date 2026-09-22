import { model, models, Schema, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';

export interface ScreenerPresetDocument {
  userId: string;
  name: string;
  filters: { query: string; rsiMax: number; relationship: string; sort: string };
  schemaVersion: 1;
  createdAt: Date;
  updatedAt: Date;
}
const schema = new Schema<ScreenerPresetDocument>({
  userId: { type: String, required: true, index: true }, name: { type: String, required: true, maxlength: 60 },
  filters: { type: Schema.Types.Mixed, required: true }, schemaVersion: { type: Number, default: 1 },
}, { timestamps: true });
schema.plugin(backupWriteGuardPlugin);
schema.index({ userId: 1, name: 1 }, { unique: true });
export const ScreenerPresetModel: Model<ScreenerPresetDocument> = (models?.ScreenerPreset as Model<ScreenerPresetDocument>) || model<ScreenerPresetDocument>('ScreenerPreset', schema);
