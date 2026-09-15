import mongoose, { type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';

type UserQuota = {
  userId: string;
  watchlistItems: number;
  activeAlerts: number;
  watchlistInitialized: boolean;
  alertsInitialized: boolean;
  revision: number;
};

const schema = new mongoose.Schema<UserQuota>({
  userId: { type: String, required: true, unique: true, immutable: true },
  watchlistItems: { type: Number, required: true, default: 0, min: 0 },
  activeAlerts: { type: Number, required: true, default: 0, min: 0 },
  watchlistInitialized: { type: Boolean, required: true, default: false },
  alertsInitialized: { type: Boolean, required: true, default: false },
  revision: { type: Number, required: true, default: 0 },
}, { timestamps: true });
schema.plugin(backupWriteGuardPlugin);

export const UserQuotaModel: Model<UserQuota> =
  (mongoose.models.UserQuota as Model<UserQuota>) || mongoose.model<UserQuota>('UserQuota', schema);
