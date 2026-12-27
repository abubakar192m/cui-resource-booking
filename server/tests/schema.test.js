import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import mongoose from 'mongoose';
import { ensureSchema } from '../src/config/db.js';
import { COLLECTION_VALIDATORS } from '../src/models/index.js';
import { resetDatabase, teardown } from './helpers.js';

describe('ensureSchema on an existing database', () => {
  beforeAll(resetDatabase);
  afterAll(teardown);

  it('does not run collMod when the validators are unchanged', async () => {
    const db = mongoose.connection.db;
    const command = jest.spyOn(db, 'command');
    await ensureSchema();
    expect(command.mock.calls.filter(([cmd]) => 'collMod' in cmd)).toHaveLength(0);
    command.mockRestore();
  });

  it('keeps booting when a changed validator may not be applied (readWrite-only user)', async () => {
    const db = mongoose.connection.db;
    await db.command({ collMod: 'equipment', validator: { name: { $type: 'string' } } });
    const command = jest.spyOn(db, 'command').mockImplementation(async (cmd) => {
      if ('collMod' in cmd) throw Object.assign(new Error('not authorized'), { code: 13 });
      return { ok: 1 };
    });
    await expect(ensureSchema()).resolves.toBeUndefined();
    expect(command).toHaveBeenCalledWith(expect.objectContaining({ collMod: 'equipment' }));
    command.mockRestore();

    // With permission, the validator is brought back in line.
    await ensureSchema();
    const [info] = await db.listCollections({ name: 'equipment' }).toArray();
    expect(info.options.validator).toEqual(COLLECTION_VALIDATORS.equipment);
  });
});
