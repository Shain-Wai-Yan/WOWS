/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Restore the JSON backup stored in scratch/backup without deleting anything.
 *
 * Dry-run is the default. Use `--commit` only after reviewing the counts. The
 * restore preserves Mongo IDs when the row is new, and merges an existing
 * position by its unique business key (userId + symbol) if a previous partial
 * restore or another database copy already created it. It updates only the
 * four paper-trading collections represented by the backup.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { connectToDatabase } from '../database/mongoose.ts';
import {
  PaperAccountModel,
  PaperPositionModel,
  PaperOrderModel,
  PaperTradeModel,
} from '../database/models/paperTrading.model.ts';
import { currencyForSymbol } from '../lib/paper-trading/currency.ts';

type JsonRow = Record<string, any>;

const root = process.cwd();
const backupDir = path.resolve(root, process.argv.find((arg) => arg.startsWith('--dir='))?.slice(6) || 'scratch/backup');
const commit = process.argv.includes('--commit');

function objectId(value: unknown): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId(String(value));
}

function assetType(symbol: string, raw: unknown): 'stock' | 'crypto' {
  if (raw === 'crypto' || /(?:USDT|USD)$/i.test(symbol) || symbol.toUpperCase() === 'BTC') return 'crypto';
  return 'stock';
}

async function read(name: string): Promise<JsonRow[]> {
  return JSON.parse(await fs.readFile(path.join(backupDir, name), 'utf8')) as JsonRow[];
}

async function run() {
  const [accounts, positions, orders, trades] = await Promise.all([
    read('accounts.json'), read('positions.json'), read('orders.json'), read('trades.json'),
  ]);

  console.log(`Backup: ${accounts.length} accounts, ${positions.length} positions, ${orders.length} orders, ${trades.length} trades`);
  console.log(commit ? 'Mode: COMMIT (upsert only; no collection deletes)' : 'Mode: DRY RUN (no database writes)');
  if (!commit) return;

  const connection = await connectToDatabase();
  const session = await connection.startSession();
  try {
    await session.withTransaction(async () => {
      await PaperAccountModel.bulkWrite(
        accounts.map((row) => ({
          updateOne: {
            filter: { _id: objectId(row._id) },
            update: { $set: {
              userId: String(row.userId), cash: Number(row.cash), startingCash: Number(row.startingCash),
              resetCount: Number(row.resetCount || 0), accountingVersion: 1, ledgerVersion: 0,
              createdAt: new Date(row.createdAt), needsWork: Boolean(row.needsWork),
            } },
            upsert: true,
          },
        })),
        { session },
      );

      await PaperPositionModel.bulkWrite(
        positions.map((row) => {
          const symbol = String(row.symbol).toUpperCase();
          const avgCostNative = Number(row.avgCostNative ?? row.avgCost ?? 0);
          const type = assetType(symbol, row.assetType);
          const currency = currencyForSymbol(symbol, type);
          return { updateOne: {
            filter: { $or: [{ _id: objectId(row._id) }, { userId: String(row.userId), symbol }] },
            update: { $set: {
              userId: String(row.userId), symbol, assetType: type, quantity: Number(row.quantity), currency,
              avgCostNative, costBasisUsd: Math.abs(Number(row.quantity)) * avgCostNative,
              updatedAt: new Date(row.updatedAt || Date.now()),
            }, $setOnInsert: { _id: objectId(row._id) } },
            upsert: true,
          } };
        }),
        { session },
      );

      await PaperOrderModel.bulkWrite(
        orders.map((row) => {
          const symbol = String(row.symbol).toUpperCase();
          const type = assetType(symbol, row.assetType);
          const currency = currencyForSymbol(symbol, type);
          const price = Number(row.filledPrice ?? row.limitPrice ?? row.stopPrice ?? 0);
          return { updateOne: {
            filter: { _id: objectId(row._id) },
            update: { $set: {
              userId: String(row.userId), symbol, assetType: type, side: row.side, type: row.type,
              quantity: Number(row.quantity), currency, estimatedFxRate: currency === 'USD' ? 1 : 0,
              estimatedUsdValue: currency === 'USD' && price > 0 ? Math.abs(Number(row.quantity)) * price : undefined,
              limitPrice: row.limitPrice ?? undefined, stopPrice: row.stopPrice ?? undefined,
              timeInForce: row.timeInForce || 'gtc', status: row.status || 'open',
              filledPrice: row.filledPrice ?? undefined, filledQty: row.filledQty ?? undefined,
              reason: row.reason ?? undefined, createdAt: new Date(row.createdAt),
              filledAt: row.filledAt ? new Date(row.filledAt) : undefined,
            } },
            upsert: true,
          } };
        }),
        { session },
      );

      await PaperTradeModel.bulkWrite(
        trades.map((row) => {
          const symbol = String(row.symbol).toUpperCase();
          const priceNative = Number(row.priceNative ?? row.price ?? 0);
          const type = assetType(symbol, row.assetType);
          const currency = currencyForSymbol(symbol, type);
          return { updateOne: {
            filter: { _id: objectId(row._id) },
            update: { $set: {
              userId: String(row.userId), symbol, side: row.side, quantity: Number(row.quantity), currency,
              priceNative, fxPair: currency === 'USD' ? 'USDUSD' : `${currency}USD=X`,
              fxRate: currency === 'USD' ? 1 : 0,
              notionalNative: Math.abs(Number(row.quantity)) * priceNative,
              notionalUsd: currency === 'USD' ? Math.abs(Number(row.quantity)) * priceNative : 0,
              commission: Number(row.commission || 0), realizedPnl: Number(row.realizedPnl || 0),
              executedAt: new Date(row.executedAt),
            } },
            upsert: true,
          } };
        }),
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  console.log('Restore complete. Run the v2 ledger migration next to replace legacy foreign-currency FX assumptions.');
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
