import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import {
  app,
  bearer,
  createEquipment,
  loanDates,
  loginAs,
  db,
  resetDatabase,
  teardown,
} from './helpers.js';

describe('equipment', () => {
  let student;
  let staff;

  beforeAll(async () => {
    await resetDatabase();
    student = await loginAs('student');
    staff = await loginAs('staff');
  });
  afterAll(teardown);

  it('#2 student POST /equipment returns 403', async () => {
    const res = await request(app)
      .post('/api/equipment')
      .set(bearer(student))
      .send({ name: 'Nope', category: 'Testing', totalQuantity: 1 });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('#3 staff POST /equipment returns 201 with available = total', async () => {
    const res = await request(app)
      .post('/api/equipment')
      .set(bearer(staff))
      .send({ name: 'Spectrometer', category: 'Chemistry', totalQuantity: 4, location: 'Lab 3' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      name: 'Spectrometer',
      totalQuantity: 4,
      availableQuantity: 4,
      isActive: true,
    });
  });

  it('#4 student GET /equipment returns 200 with pagination meta', async () => {
    const res = await request(app).get('/api/equipment?pageSize=5').set(bearer(student));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(5);
    expect(res.body.meta).toMatchObject({ page: 1, pageSize: 5, total: 28 });
  });

  it('filters by category, search and availability', async () => {
    const byCategory = await request(app)
      .get('/api/equipment?category=robotics')
      .set(bearer(student));
    expect(byCategory.body.data.map((e) => e.category)).toEqual(Array(5).fill('Robotics'));

    const bySearch = await request(app).get('/api/equipment?search=SCOPE').set(bearer(student));
    expect(bySearch.body.data.map((e) => e.name).sort()).toEqual([
      'Digital Microscope',
      'Oscilloscope',
    ]);

    const available = await request(app)
      .get('/api/equipment?available=true&pageSize=50')
      .set(bearer(student));
    expect(available.body.data.every((e) => e.availableQuantity > 0)).toBe(true);
    expect(available.body.data.find((e) => e.name === 'Thermal Camera')).toBeUndefined();
  });

  it('rejects invalid input with 422', async () => {
    const res = await request(app)
      .post('/api/equipment')
      .set(bearer(staff))
      .send({ name: 'X', category: '', totalQuantity: -1 });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('unknown equipment returns 404', async () => {
    const res = await request(app).get('/api/equipment/does-not-exist').set(bearer(student));
    expect(res.status).toBe(404);
  });

  it('PUT refuses a total below the units on loan (409 QUANTITY_BELOW_ON_LOAN)', async () => {
    const eq = await createEquipment(staff, { name: 'Shrinkable', totalQuantity: 5 });
    await request(app)
      .post(`/api/equipment/${eq.id}/loans`)
      .set(bearer(student))
      .send({ quantity: 3, ...loanDates() })
      .expect(201);

    const tooSmall = await request(app)
      .put(`/api/equipment/${eq.id}`)
      .set(bearer(staff))
      .send({ totalQuantity: 2 });
    expect(tooSmall.status).toBe(409);
    expect(tooSmall.body.code).toBe('QUANTITY_BELOW_ON_LOAN');

    const ok = await request(app)
      .put(`/api/equipment/${eq.id}`)
      .set(bearer(staff))
      .send({ totalQuantity: 8 });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ totalQuantity: 8, availableQuantity: 5 });
  });

  it('#21 staff DELETE equipment with active loans returns 409 HAS_ACTIVE_LOANS', async () => {
    const oscilloscope = await db.equipment({ name: 'Oscilloscope' });
    const res = await request(app).delete(`/api/equipment/${oscilloscope.id}`).set(bearer(staff));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('HAS_ACTIVE_LOANS');
  });

  it('DELETE soft-deletes: hidden from students, still visible to staff', async () => {
    const eq = await createEquipment(staff, { name: 'Retired Item' });
    const del = await request(app).delete(`/api/equipment/${eq.id}`).set(bearer(staff));
    expect(del.status).toBe(204);

    expect((await request(app).get(`/api/equipment/${eq.id}`).set(bearer(student))).status).toBe(
      404,
    );
    const asStaff = await request(app).get(`/api/equipment/${eq.id}`).set(bearer(staff));
    expect(asStaff.status).toBe(200);
    expect(asStaff.body.data.isActive).toBe(false);

    const loan = await request(app)
      .post(`/api/equipment/${eq.id}/loans`)
      .set(bearer(student))
      .send({ quantity: 1, ...loanDates() });
    expect(loan.status).toBe(404);
  });

  it('malformed and unknown ids give 404, never 500', async () => {
    for (const id of ['does-not-exist', 'abcdefabcdef', '000000000000000000000000', "'; drop"]) {
      const res = await request(app).get(`/api/equipment/${encodeURIComponent(id)}`).set(bearer(student));
      expect(res.status).toBe(404);
      expect(typeof res.body.message).toBe('string');
    }
    const update = await request(app)
      .put('/api/equipment/not-an-id')
      .set(bearer(staff))
      .send({ name: 'Ghost' });
    expect(update.status).toBe(404);
    const nested = await request(app).get('/api/equipment/not-an-id/loans').set(bearer(staff));
    expect(nested.status).toBe(404);
  });

  it('search text is matched literally, not as a regular expression', async () => {
    await createEquipment(staff, { name: 'Probe (x.*) Kit', category: 'Testing', totalQuantity: 1 });
    const literal = await request(app)
      .get('/api/equipment')
      .query({ search: '(x.*)' })
      .set(bearer(student));
    expect(literal.status).toBe(200);
    expect(literal.body.data.map((e) => e.name)).toEqual(['Probe (x.*) Kit']);
    for (const search of ['.*z', '[', '(?', '\\']) {
      const res = await request(app).get('/api/equipment').query({ search }).set(bearer(student));
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(0);
    }
  });

  it('writes without a token get 401', async () => {
    const res = await request(app).post('/api/equipment').send({ name: 'X', category: 'Y', totalQuantity: 1 });
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Authentication required');
  });
});
