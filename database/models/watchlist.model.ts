import mongoose, { type Document, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';
const { Schema, model, models } = mongoose;
import {
  DEFAULT_LIST_NAME,
  LIST_NAME_MAX_LENGTH,
  WATCH_NOTE_MAX_LENGTH,
} from '../../lib/watchlist/format.ts';

export interface WatchlistItem extends Document {
  userId: string;
  symbol: string;
  company: string;
  addedAt: Date;
  /** What the user thinks it is worth. Absent means they have no view yet. */
  targetPrice?: number;
  /** Why they are watching it. */
  note?: string;
  /** Which named list it belongs to. Everything starts in `Default`. */
  listName?: string;
}

// Doubled, because Mongoose's `maxlength` counts UTF-16 units while the pure
// caps count code points — see the note in `docs/ARCHITECTURE.md` §11.
const NOTE_MAXLENGTH_UTF16 = WATCH_NOTE_MAX_LENGTH * 2;
const LIST_MAXLENGTH_UTF16 = LIST_NAME_MAX_LENGTH * 2;

const WatchlistSchema = new Schema<WatchlistItem>(
  {
    userId: { type: String, required: true, index: true },
    symbol: { type: String, required: true, uppercase: true, trim: true },
    company: { type: String, required: true, trim: true, maxlength: 120 },
    addedAt: { type: Date, default: Date.now },
    targetPrice: { type: Number, min: 0 },
    note: { type: String, maxlength: NOTE_MAXLENGTH_UTF16, trim: true },
    listName: { type: String, maxlength: LIST_MAXLENGTH_UTF16, trim: true, default: DEFAULT_LIST_NAME },
  },
  { timestamps: false }
);
WatchlistSchema.plugin(backupWriteGuardPlugin);

// Prevent duplicate symbols per user
WatchlistSchema.index({ userId: 1, symbol: 1 }, { unique: true });

export const Watchlist: Model<WatchlistItem> =
  (models?.Watchlist as Model<WatchlistItem>) || model<WatchlistItem>('Watchlist', WatchlistSchema);
