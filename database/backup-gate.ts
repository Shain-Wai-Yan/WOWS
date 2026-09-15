import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import type mongoose from 'mongoose';
import type { Schema } from 'mongoose';
import { connectToDatabase } from './mongoose.ts';

type Db = NonNullable<typeof mongoose.connection.db>;
type Document = Record<string, unknown>;

/**
 * The backup gate protects a logical MongoDB dump on Atlas Free, where
 * mongodump --oplog is unavailable. Control records deliberately live in a
 * different database so neither they nor their change-stream events are part
 * of the protected application database.
 */
export const BACKUP_CONTROL_COLLECTION = 'backup_controls';
export const BACKUP_PERMIT_COLLECTION = 'backup_write_permits';
export const BACKUP_RUN_COLLECTION = 'backup_runs';
export const BACKUP_CONTROL_ID = 'application-write-gate';

const DEFAULT_PERMIT_MS = 60_000;
const context = new AsyncLocalStorage<{ permitId: string; expiresAt: number }>();

export class BackupWriteBlockedError extends Error {
  readonly code = 'BACKUP_MAINTENANCE';

  constructor(message = 'Writes are temporarily paused while a consistent backup is created.') {
    super(message);
    this.name = 'BackupWriteBlockedError';
  }
}

/** Safe across module boundaries where `instanceof` is not reliable. */
export function isBackupWriteBlockedError(error: unknown): error is BackupWriteBlockedError {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && (error as { code?: unknown }).code === 'BACKUP_MAINTENANCE';
}

/** The action-safe message shown while a short, consistent backup is running. */
export const BACKUP_MAINTENANCE_MESSAGE = 'System is under brief maintenance for a protected backup. Please try again in a few minutes.';

export type BackupGateState = 'idle' | 'draining' | 'frozen' | 'released';

type BackupControl = {
  _id: string;
  state: BackupGateState;
  ownerId?: string;
  leaseExpiresAt?: Date;
  updatedAt: Date;
  frozenAt?: Date;
  releasedAt?: Date;
};

type WritePermit = {
  _id: string;
  operation: string;
  expiresAt: Date;
  createdAt: Date;
};

export const backupGateEnabled = (): boolean => process.env.BACKUP_GATE_ENABLED === 'true';

function controlDatabaseName(applicationDatabase: string): string {
  return process.env.BACKUP_CONTROL_DATABASE || `${applicationDatabase}_backup_control`;
}

export async function backupDatabases(): Promise<{ app: Db; control: Db }> {
  const mongoose = await connectToDatabase();
  const app = mongoose.connection.db;
  if (!app) throw new Error('MongoDB connection not found');
  return { app, control: app.client.db(controlDatabaseName(app.databaseName)) };
}

async function ensureControl(control: Db): Promise<void> {
  await control.collection<BackupControl>(BACKUP_CONTROL_COLLECTION).updateOne(
    { _id: BACKUP_CONTROL_ID },
    { $setOnInsert: { state: 'idle', updatedAt: new Date() } },
    { upsert: true },
  );
}

async function expireStaleState(control: Db): Promise<void> {
  const now = new Date();
  await control.collection<WritePermit>(BACKUP_PERMIT_COLLECTION).deleteMany({ expiresAt: { $lte: now } });
  await control.collection<BackupControl>(BACKUP_CONTROL_COLLECTION).updateOne(
    { _id: BACKUP_CONTROL_ID, state: { $in: ['draining', 'frozen'] }, leaseExpiresAt: { $lte: now } },
    { $set: { state: 'released', releasedAt: now, updatedAt: now } },
  );
  await control.collection<BackupControl>(BACKUP_CONTROL_COLLECTION).updateOne(
    { _id: BACKUP_CONTROL_ID, state: 'released' },
    { $set: { state: 'idle', updatedAt: now }, $unset: { ownerId: '', leaseExpiresAt: '', frozenAt: '', releasedAt: '' } },
  );
}

async function acquirePermit(operation: string, permitMs: number): Promise<{ permit: WritePermit; control: Db }> {
  const { control } = await backupDatabases();
  await ensureControl(control);
  await expireStaleState(control);

  const permit: WritePermit = {
    _id: crypto.randomUUID(),
    operation,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + permitMs),
  };

  // Inserting first is intentional: if draining starts before the state check,
  // the conditional update fails and no protected operation begins.
  await control.collection<WritePermit>(BACKUP_PERMIT_COLLECTION).insertOne(permit);
  const admitted = await control.collection<BackupControl>(BACKUP_CONTROL_COLLECTION).findOneAndUpdate(
    { _id: BACKUP_CONTROL_ID, state: 'idle' },
    { $set: { updatedAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!admitted) {
    await control.collection<WritePermit>(BACKUP_PERMIT_COLLECTION).deleteOne({ _id: permit._id });
    throw new BackupWriteBlockedError();
  }
  return { permit, control };
}

/** Wrap one logical mutation so backup draining can wait for it to finish. */
export async function withWritePermit<T>(operation: string, run: () => Promise<T>, permitMs = DEFAULT_PERMIT_MS): Promise<T> {
  if (!backupGateEnabled()) return run();
  if (context.getStore()) return run();

  const { permit, control } = await acquirePermit(operation, permitMs);
  const localContext = { permitId: permit._id, expiresAt: Date.now() + permitMs };
  const heartbeat = setInterval(() => {
    const expiresAt = new Date(Date.now() + permitMs);
    localContext.expiresAt = expiresAt.getTime();
    control.collection<WritePermit>(BACKUP_PERMIT_COLLECTION)
      .updateOne({ _id: permit._id }, { $set: { expiresAt } })
      .catch(() => {});
  }, Math.max(1_000, Math.floor(permitMs / 2)));

  try {
    // Mongoose update/delete operations return lazy thenables rather than
    // native promises. Adopt the result while the AsyncLocalStorage scope is
    // still active so their pre-write middleware can see this permit.
    return await context.run(localContext, async () => await run());
  } finally {
    clearInterval(heartbeat);
    await control.collection<WritePermit>(BACKUP_PERMIT_COLLECTION).deleteOne({ _id: permit._id }).catch(() => {});
  }
}

/** Used by Mongoose middleware and guarded native collections. */
export async function assertWritePermit(): Promise<void> {
  if (!backupGateEnabled()) return;
  const active = context.getStore();
  if (!active || active.expiresAt <= Date.now()) throw new BackupWriteBlockedError();
}

/** Begin draining; callers must wait for permits then call freezeBackupGate. */
export async function beginBackupDrain(ownerId: string, leaseMs: number): Promise<void> {
  if (!ownerId || !Number.isFinite(leaseMs) || leaseMs <= 0) throw new Error('A backup owner and positive lease are required');
  const { control } = await backupDatabases();
  await ensureControl(control);
  await expireStaleState(control);
  const now = new Date();
  const result = await control.collection<BackupControl>(BACKUP_CONTROL_COLLECTION).updateOne(
    { _id: BACKUP_CONTROL_ID, state: 'idle' },
    { $set: { ownerId, state: 'draining', leaseExpiresAt: new Date(now.getTime() + leaseMs), updatedAt: now } },
  );
  if (result.modifiedCount !== 1) throw new Error('A backup gate is already active');
}

export async function activeWritePermits(): Promise<number> {
  const { control } = await backupDatabases();
  await expireStaleState(control);
  return control.collection<WritePermit>(BACKUP_PERMIT_COLLECTION).countDocuments({ expiresAt: { $gt: new Date() } });
}

export async function freezeBackupGate(ownerId: string): Promise<void> {
  if (!ownerId) throw new Error('A backup owner is required');
  const { control } = await backupDatabases();
  if (await activeWritePermits() !== 0) throw new Error('Cannot freeze backup gate while writes are active');
  const now = new Date();
  const result = await control.collection<BackupControl>(BACKUP_CONTROL_COLLECTION).updateOne(
    { _id: BACKUP_CONTROL_ID, ownerId, state: 'draining', leaseExpiresAt: { $gt: now } },
    { $set: { state: 'frozen', frozenAt: now, updatedAt: now } },
  );
  if (result.modifiedCount !== 1) throw new Error('Backup gate was not draining');
}

export async function releaseBackupGate(ownerId: string): Promise<void> {
  if (!ownerId) throw new Error('A backup owner is required');
  const { control } = await backupDatabases();
  const now = new Date();
  await control.collection<BackupControl>(BACKUP_CONTROL_COLLECTION).updateOne(
    { _id: BACKUP_CONTROL_ID, ownerId, state: { $in: ['draining', 'frozen', 'released'] } },
    { $set: { state: 'idle', updatedAt: now, releasedAt: now }, $unset: { ownerId: '', leaseExpiresAt: '', frozenAt: '' } },
  );
}

/** Independent watchdog entry point; returns true only when recovery occurred. */
export async function recoverExpiredBackupGate(): Promise<boolean> {
  const { control } = await backupDatabases();
  await ensureControl(control);
  const before = await control.collection<BackupControl>(BACKUP_CONTROL_COLLECTION).findOne({ _id: BACKUP_CONTROL_ID });
  await expireStaleState(control);
  const after = await control.collection<BackupControl>(BACKUP_CONTROL_COLLECTION).findOne({ _id: BACKUP_CONTROL_ID });
  return Boolean(before && before.state !== 'idle' && after?.state === 'idle');
}

const MUTATING_METHODS = new Set([
  'insertOne', 'insertMany', 'updateOne', 'updateMany', 'replaceOne', 'deleteOne', 'deleteMany',
  'bulkWrite', 'findOneAndUpdate', 'findOneAndReplace', 'findOneAndDelete',
]);

/**
 * A minimal DB facade for Better Auth and direct driver writes. Reads retain
 * native behaviour; every recognised driver mutation must own a permit.
 */
export function guardedDb<T extends object>(db: T): T {
  return new Proxy(db, {
    get(target, property, receiver) {
      if (property !== 'collection') return Reflect.get(target, property, receiver);
      return (name: string, ...args: unknown[]) => {
        const collection = (target as unknown as Db).collection(name, ...(args as []));
        return new Proxy(collection, {
          get(collectionTarget, method, collectionReceiver) {
            const value = Reflect.get(collectionTarget, method, collectionReceiver);
            if (typeof value !== 'function') return value;
            if (typeof method !== 'string' || !MUTATING_METHODS.has(method)) return value.bind(collectionTarget);
            return async (...methodArgs: unknown[]) => {
              await assertWritePermit();
              return value.apply(collectionTarget, methodArgs);
            };
          },
        });
      };
    },
  }) as T;
}

/** Attach to every application schema. Control collections never use Mongoose. */
export function backupWriteGuardPlugin(schema: Schema): void {
  const operations = [
    'save', 'insertMany', 'updateOne', 'updateMany', 'replaceOne', 'deleteOne', 'deleteMany',
    'findOneAndUpdate', 'findOneAndReplace', 'findOneAndDelete', 'bulkWrite',
  ];
  for (const operation of operations) {
    schema.pre(operation as never, async function backupWritePermitMiddleware() {
      await assertWritePermit();
    });
  }
}

export type ProtectedCollectionSnapshot = { name: string; documents: number; indexes: Document[] };

export async function snapshotApplicationCollections(): Promise<{ database: string; collections: ProtectedCollectionSnapshot[] }> {
  const { app } = await backupDatabases();
  const collections = await app.listCollections({}, { nameOnly: true }).toArray();
  const snapshots = await Promise.all(collections.map(async ({ name }) => ({
    name,
    documents: await app.collection(name).countDocuments(),
    indexes: await app.collection(name).indexes(),
  })));
  return { database: app.databaseName, collections: snapshots.sort((a, b) => a.name.localeCompare(b.name)) };
}

export async function createBackupRun(runId: string): Promise<void> {
  const { control } = await backupDatabases();
  await control.collection<{ _id: string; [key: string]: unknown }>(BACKUP_RUN_COLLECTION)
    .insertOne({ _id: runId, status: 'observing', startedAt: new Date() });
}

export async function updateBackupRun(runId: string, update: Document): Promise<void> {
  const { control } = await backupDatabases();
  await control.collection<{ _id: string; [key: string]: unknown }>(BACKUP_RUN_COLLECTION).updateOne(
    { _id: runId },
    { $set: { ...update, updatedAt: new Date() } },
  );
}
