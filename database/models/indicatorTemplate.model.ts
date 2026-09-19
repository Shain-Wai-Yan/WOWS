import mongoose, { type Document, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';

const { Schema, model, models } = mongoose;

export interface IndicatorTemplateDocument extends Document {
  userId: string;
  name: string;
  templateData: Record<string, unknown>;
  studyCount: number;
  studyNames: string[];
  createdAt: Date;
  updatedAt: Date;
}

const IndicatorTemplateSchema = new Schema<IndicatorTemplateDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    templateData: { type: Schema.Types.Mixed, required: true },
    studyCount: { type: Number, default: 0, min: 0, max: 30 },
    studyNames: { type: [String], default: [] },
  },
  { timestamps: true }
);

IndicatorTemplateSchema.plugin(backupWriteGuardPlugin);

// Query optimization for user's templates
IndicatorTemplateSchema.index({ userId: 1, updatedAt: -1 });

export const IndicatorTemplate: Model<IndicatorTemplateDocument> =
  (models?.IndicatorTemplate as Model<IndicatorTemplateDocument>) ||
  model<IndicatorTemplateDocument>('IndicatorTemplate', IndicatorTemplateSchema);
