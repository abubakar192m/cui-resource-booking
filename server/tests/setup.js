// Starts every run from an empty test database.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export default async function setup() {
  dotenv.config({ path: path.join(serverRoot, '.env'), quiet: true });
  const testUri = process.env.TEST_MONGODB_URI || 'mongodb://localhost:27017/cui_booking_test';
  const devUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/cui_booking';
  if (testUri === devUri) {
    throw new Error('TEST_MONGODB_URI must differ from MONGODB_URI — tests wipe the database');
  }
  const conn = await mongoose
    .createConnection(testUri, { serverSelectionTimeoutMS: 5000 })
    .asPromise();
  await conn.dropDatabase();
  await conn.close();
}
