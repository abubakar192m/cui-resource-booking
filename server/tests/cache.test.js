import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import {
  app,
  bearer,
  loanDates,
  loginAs,
  prisma,
  redis,
  resetDatabase,
  teardown,
} from './helpers.js';

describe('equipment caching (Redis)', () => {
  let student;
  let staff;

  beforeAll(async () => {
    await resetDatabase();
    student = await loginAs('student');
    staff = await loginAs('staff');
  });
  afterAll(teardown);

  it('#5 the second identical GET /equipment is served from cache (X-Cache: HIT)', async () => {
    const first = await request(app).get('/api/equipment').set(bearer(student));
    expect(first.status).toBe(200);
    expect(first.headers['x-cache']).toBe('MISS');

    const second = await request(app).get('/api/equipment').set(bearer(student));
    expect(second.headers['x-cache']).toBe('HIT');
    expect(second.body.data).toEqual(first.body.data);
  });

  it('normalises queries so equivalent requests share a key', async () => {
    await request(app).get('/api/equipment?search=Meter&page=1').set(bearer(student));
    const res = await request(app).get('/api/equipment?search=meter').set(bearer(student));
    expect(res.headers['x-cache']).toBe('HIT');
  });

  it('#6 after a staff update the next GET is a MISS and shows the new data', async () => {
    await request(app).get('/api/equipment?pageSize=50').set(bearer(student)).expect(200);
    const ph = await prisma.equipment.findFirst({ where: { name: 'pH Meter' } });

    const put = await request(app)
      .put(`/api/equipment/${ph.id}`)
      .set(bearer(staff))
      .send({ name: 'pH Meter Pro', location: 'Chemistry Lab 2' });
    expect(put.status).toBe(200);

    const res = await request(app).get('/api/equipment?pageSize=50').set(bearer(student));
    expect(res.headers['x-cache']).toBe('MISS');
    expect(res.body.data.find((e) => e.id === ph.id)).toMatchObject({
      name: 'pH Meter Pro',
      location: 'Chemistry Lab 2',
    });
  });

  it('loan activity updates stock without evicting the catalogue cache', async () => {
    await request(app).get('/api/equipment?pageSize=50').set(bearer(student));
    const warm = await request(app).get('/api/equipment?pageSize=50').set(bearer(student));
    expect(warm.headers['x-cache']).toBe('HIT');
    const before = warm.body.data.find((e) => e.name === 'Digital Multimeter');

    await request(app)
      .post(`/api/equipment/${before.id}/loans`)
      .set(bearer(student))
      .send({ quantity: 2, ...loanDates() })
      .expect(201);

    const after = await request(app).get('/api/equipment?pageSize=50').set(bearer(student));
    expect(after.headers['x-cache']).toBe('HIT');
    expect(after.body.data.find((e) => e.id === before.id).availableQuantity).toBe(
      before.availableQuantity - 2,
    );
    expect(Number(await redis.hGet('equipment:stock', before.id))).toBe(
      before.availableQuantity - 2,
    );
  });

  it('detail and categories are cached too', async () => {
    const eq = await prisma.equipment.findFirst({ where: { name: 'Centrifuge' } });
    await request(app).get(`/api/equipment/${eq.id}`).set(bearer(student));
    const detail = await request(app).get(`/api/equipment/${eq.id}`).set(bearer(student));
    expect(detail.headers['x-cache']).toBe('HIT');

    await request(app).get('/api/equipment/categories').set(bearer(student));
    const cats = await request(app).get('/api/equipment/categories').set(bearer(student));
    expect(cats.headers['x-cache']).toBe('HIT');
    expect(cats.body.data).toEqual(
      expect.arrayContaining(['Chemistry', 'Computing', 'Electronics', 'Microscopy', 'Robotics']),
    );
  });
});
