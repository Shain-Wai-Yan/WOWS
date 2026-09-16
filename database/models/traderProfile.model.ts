import mongoose, { type Document, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';
import { TRADER_BIO_MAX_CODE_POINTS, TRADER_INSIGNIAS, TRADER_THEMES } from '../../lib/trader-profile/constants.ts';

const { Schema, model, models } = mongoose;

export interface TraderProfile extends Document {
  userId: string;
  publicId: string;
  bio?: string;
  insignia: string;
  theme: string;
  isPublic: boolean;
  rulesVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const TraderProfileSchema = new Schema<TraderProfile>({
  userId: { type: String, required: true, unique: true, index: true, immutable: true },
  publicId: { type: String, required: true, unique: true, index: true, immutable: true, lowercase: true, trim: true },
  bio: { type: String, maxlength: TRADER_BIO_MAX_CODE_POINTS, trim: true },
  insignia: { type: String, required: true, enum: TRADER_INSIGNIAS, default: 'cyber-shield' },
  theme: { type: String, required: true, enum: TRADER_THEMES, default: 'emerald' },
  isPublic: { type: Boolean, required: true, default: true, index: true },
  rulesVersion: { type: Number, required: true, default: 1 },
}, { timestamps: true });

TraderProfileSchema.plugin(backupWriteGuardPlugin);

export const TraderProfileModel: Model<TraderProfile> =
  (models?.TraderProfile as Model<TraderProfile>) || model<TraderProfile>('TraderProfile', TraderProfileSchema);
