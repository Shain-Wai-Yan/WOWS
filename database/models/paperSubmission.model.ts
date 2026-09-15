import mongoose, { type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';

/** Retained across trading resets so a delayed retry cannot recreate a trade. */
export interface PaperSubmission {
  _id: string;
  userId: string;
  requestId: string;
  fingerprint: string;
  orderId: string;
  createdAt: Date;
}

const schema = new mongoose.Schema<PaperSubmission>({
  // The built-in unique _id index is the concurrency barrier, including on a
  // fresh deployment before any optional secondary indexes have been built.
  _id: { type: String, required: true },
  userId: { type: String, required: true, index: true },
  requestId: { type: String, required: true },
  fingerprint: { type: String, required: true },
  orderId: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});
schema.plugin(backupWriteGuardPlugin);

export const PaperSubmissionModel: Model<PaperSubmission> =
  (mongoose.models.PaperSubmission as Model<PaperSubmission>) || mongoose.model('PaperSubmission', schema);
