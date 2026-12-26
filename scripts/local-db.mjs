
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const databaseDir = path.join(root, '.pgdata');
const firstRun = !existsSync(path.join(databaseDir, 'PG_VERSION'));

const pg = new EmbeddedPostgres({
  databaseDir,
  user: 'postgres',
  password: 'postgres',
  port: Number(process.env.PGPORT || 5432),
  persistent: true,
  // Windows initdb otherwise picks the OS codepage (WIN1252) and rejects non-Latin text.
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => {},
});

if (firstRun) await pg.initialise();
await pg.start();

for (const db of ['cui_booking', 'cui_booking_test']) {
  try {
    await pg.createDatabase(db);
    console.log(`created database ${db}`);
  } catch {}
}

console.log('PostgreSQL 16 running on localhost:5432 (postgres/postgres). Ctrl+C to stop.');

const shutdown = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
setInterval(() => {}, 1 << 30);
