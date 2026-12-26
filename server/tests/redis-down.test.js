import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { closeRedis, isRedisReady } from '../src/config/redis.js';
import {
  app,
  availableOf,
  bearer,
  db,
  loanDates,
  loginAs,
  resetDatabase,
  teardown,
} from './helpers.js';

describe('Redis down', () => {
  let student;
  let eq;

  beforeAll(async () => {
    await resetDatabase();
    student = await loginAs('student');
    eq = await db.equipment({ name: 'Oscilloscope' });
    // Cut this process's Redis connection; MongoDB keeps working.
    closeRedis();
  });
  afterAll(teardown);

  it('the catalogue is served from MongoDB without the cache', async () => {
    expect(isRedisReady()).toBe(false);
    for (let i = 0; i < 2; i += 1) {
      const res = await request(app).get('/api/equipment').set(bearer(student));
      expect(res.status).toBe(200);
      expect(res.headers['x-cache']).toBe('MISS');
      expect(res.body.data.length).toBeGreaterThan(0);
    }
    const one = await request(app).get(`/api/equipment/${eq.id}`).set(bearer(student));
    expect(one.status).toBe(200);
    expect(one.body.data.availableQuantity).toBe(await availableOf(eq.id));
  });

  it('loans and the 409 rule still work', async () => {
    const before = await availableOf(eq.id);
    const ok = await request(app)
      .post(`/api/equipment/${eq.id}/loans`)
      .set(bearer(student))
      .send({ quantity: 1, ...loanDates() });
    expect(ok.status).toBe(201);
    expect(await availableOf(eq.id)).toBe(before - 1);

    const tooMany = await request(app)
      .post(`/api/equipment/${eq.id}/loans`)
      .set(bearer(student))
      .send({ quantity: before, ...loanDates() });
    expect(tooMany.status).toBe(409);
    expect(tooMany.body.message).toBe('Not enough units left');
  });

  it('health reports redis down but the API stays up', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ db: 'up', redis: 'down' });
  });
});
