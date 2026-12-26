import mongoose from 'mongoose';
import {
  COLLECTION_VALIDATORS,
  ActivityLog,
  Equipment,
  Loan,
  RefreshToken,
  User,
} from '../models/index.js';
import { env } from './env.js';

mongoose.set('strictQuery', true);
// ensureSchema() creates collections (with their validators) and indexes in a fixed order.
// Mongoose's own auto-create would race it on connect.
mongoose.set('autoCreate', false);
mongoose.set('autoIndex', false);

const MODELS = [User, Equipment, Loan, RefreshToken, ActivityLog];
const NAMESPACE_EXISTS = 48;

export async function connectDb(uri = env.mongoUri) {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  await ensureSchema();
  return mongoose.connection;
}

// Creates collections with their validators (or updates the validators) and builds indexes.
export async function ensureSchema() {
  const db = mongoose.connection.db;
  const existing = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name),
  );
  for (const [name, validator] of Object.entries(COLLECTION_VALIDATORS)) {
    if (existing.has(name)) await db.command({ collMod: name, validator });
    else await db.createCollection(name, { validator });
  }
  for (const model of MODELS) {
    if (
      !existing.has(model.collection.collectionName) &&
      !COLLECTION_VALIDATORS[model.collection.collectionName]
    ) {
      await model.createCollection().catch((err) => {
        if (err.code !== NAMESPACE_EXISTS) throw err;
      });
    }
    await model.createIndexes();
  }
}

export const isDbUp = async () => {
  try {
    if (mongoose.connection.readyState !== 1) return false;
    await mongoose.connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
};

export const disconnectDb = () => mongoose.disconnect();
