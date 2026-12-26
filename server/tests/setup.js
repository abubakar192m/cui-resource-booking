// Rebuilds the test database from the migrations once before all suites.
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export default function setup() {
  dotenv.config({ path: path.join(serverRoot, '.env') });
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) throw new Error('TEST_DATABASE_URL must be set (see .env.example)');
  if (testUrl === process.env.DATABASE_URL) {
    throw new Error('TEST_DATABASE_URL must differ from DATABASE_URL — tests wipe the database');
  }
  execSync('npx prisma migrate reset --force --skip-seed --skip-generate', {
    cwd: serverRoot,
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: 'pipe',
  });
}
