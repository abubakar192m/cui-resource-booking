// The final-exam contract under /api/v1: one block per route, one test per status code.
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { DEMO_PASSWORD, seed } from '../src/seed.js';
import { User } from '../src/models/index.js';
import { app, availableOf, bearer, db, Equipment, Loan, resetDatabase, teardown } from './helpers.js';

const login = (body) => request(app).post('/api/v1/auth/login').send(body);

async function tokenFor(username) {
  const res = await login({ username, password: DEMO_PASSWORD });
  if (res.status !== 200) throw new Error(`login failed for ${username}: ${res.status}`);
  return res.body.accessToken;
}

const UNKNOWN_ID = '0123456789abcdef01234567';

// Every error body names the problem and carries the id that is also in the logs.
function expectErrorBody(res, code) {
  expect(res.body).toMatchObject({ success: false, code, message: expect.any(String) });
  expect(res.body.message.length).toBeGreaterThan(0);
  expect(res.body.correlationId).toBe(res.headers['x-correlation-id']);
}

describe('/api/v1 contract', () => {
  let student1;
  let student2;
  let staff1;
  let admin;

  beforeAll(async () => {
    await resetDatabase();
    [student1, student2, staff1, admin] = await Promise.all([
      tokenFor('student1'),
      tokenFor('student2'),
      tokenFor('staff1'),
      tokenFor('admin'),
    ]);
  });
  afterAll(teardown);

  describe('POST /auth/login', () => {
    it('200 by username, with the token and user in the body', async () => {
      const res = await login({ username: 'student1', password: 'pass1234' });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.accessToken).toEqual(expect.any(String));
      expect(res.body.user).toMatchObject({ username: 'student1', role: 'student' });
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it('200 by email, and the username is case insensitive', async () => {
      expect((await login({ email: 'staff1@cui.edu.pk', password: 'pass1234' })).status).toBe(200);
      const res = await login({ username: 'STAFF1', password: 'pass1234' });
      expect(res.status).toBe(200);
      expect(res.body.user.role).toBe('staff');
    });

    it('401 with one message for a wrong password or an unknown user', async () => {
      const wrong = await login({ username: 'student1', password: 'wrong-pass' });
      const unknown = await login({ username: 'nobody', password: 'pass1234' });
      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expectErrorBody(wrong, 'INVALID_CREDENTIALS');
      expect(unknown.body.message).toBe(wrong.body.message);
    });

    it('422 when fields are missing', async () => {
      const res = await login({ password: 'pass1234' });
      expect(res.status).toBe(422);
      expectErrorBody(res, 'VALIDATION_ERROR');
      expect((await login({ username: 'student1' })).status).toBe(422);
    });
  });

  describe('GET /resources', () => {
    it('200 without a token, with page meta (default limit 12)', async () => {
      const res = await request(app).get('/api/v1/resources');
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(12);
      expect(res.body.meta).toEqual({ page: 1, limit: 12, total: 27, totalPages: 3 });
      expect(res.body.data[0]).toMatchObject({
        id: expect.any(String),
        name: expect.any(String),
        availableQuantity: expect.any(Number),
        totalQuantity: expect.any(Number),
      });
    });

    it('caps the limit at 50', async () => {
      const res = await request(app).get('/api/v1/resources?limit=500');
      expect(res.status).toBe(200);
      expect(res.body.meta.limit).toBe(50);
      expect(res.body.data).toHaveLength(27);
    });

    it('a page past the end is 200 with no rows', async () => {
      const res = await request(app).get('/api/v1/resources?page=9&limit=12');
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta).toMatchObject({ page: 9, total: 27, totalPages: 3 });
    });

    it('q searches names, case insensitive, and is not a regex', async () => {
      const res = await request(app).get('/api/v1/resources?q=SCOPE');
      expect(res.body.data.map((r) => r.name).sort()).toEqual([
        'Digital Microscope',
        'Oscilloscope',
      ]);
      const regex = await request(app).get('/api/v1/resources?q=.*');
      expect(regex.status).toBe(200);
      expect(regex.body.meta.total).toBe(0);
    });

    it('422 for a page that is not a number', async () => {
      const res = await request(app).get('/api/v1/resources?page=abc');
      expect(res.status).toBe(422);
      expectErrorBody(res, 'VALIDATION_ERROR');
    });
  });

  describe('GET /resources/:id', () => {
    it('200 for a known id', async () => {
      const camera = await db.equipment({ name: 'Thermal Camera' });
      const res = await request(app).get(`/api/v1/resources/${camera.id}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id: camera.id, availableQuantity: 0, totalQuantity: 1 });
    });

    it('404 for an unknown id and for a malformed one', async () => {
      const unknown = await request(app).get(`/api/v1/resources/${UNKNOWN_ID}`);
      const malformed = await request(app).get('/api/v1/resources/not-an-id');
      expect(unknown.status).toBe(404);
      expect(malformed.status).toBe(404);
      expect(unknown.body.success).toBe(false);
      expect(unknown.body.correlationId).toBe(unknown.headers['x-correlation-id']);
    });
  });

  describe('POST /bookings', () => {
    const book = (token, body) =>
      request(app).post('/api/v1/bookings').set(bearer(token)).send(body);

    it('401 without a token', async () => {
      const res = await request(app).post('/api/v1/bookings').send({});
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('403 for staff', async () => {
      const kit = await db.equipment({ name: 'Breadboard Kit' });
      const res = await book(staff1, { resourceId: kit.id, quantity: 1 });
      expect(res.status).toBe(403);
      expectErrorBody(res, 'FORBIDDEN');
    });

    it('201 for a student, defaulting to a 7 day loan from today', async () => {
      const kit = await db.equipment({ name: 'Breadboard Kit' });
      const res = await book(student1, { resourceId: kit.id, quantity: 2, purpose: 'Lab 3' });
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({ equipmentId: kit.id, quantity: 2, status: 'pending' });
      const days = (new Date(res.body.data.endDate) - new Date(res.body.data.startDate)) / 86_400_000;
      expect(days).toBe(7);
      expect(await availableOf(kit.id)).toBe(28);
    });

    it('409 "Not enough units left" for the fully lent item, stock unchanged', async () => {
      const camera = await db.equipment({ name: 'Thermal Camera' });
      const res = await book(student1, { resourceId: camera.id, quantity: 1 });
      expect(res.status).toBe(409);
      expectErrorBody(res, 'NOT_ENOUGH_UNITS');
      expect(res.body.message).toBe('Not enough units left');
      expect(await availableOf(camera.id)).toBe(0);
    });

    it('the last unit goes to exactly one of two students booking it together', async () => {
      const drone = await db.equipment({ name: 'Quadcopter Drone Kit' });
      const results = await Promise.all([
        book(student1, { resourceId: drone.id, quantity: 1 }),
        book(student2, { resourceId: drone.id, quantity: 1 }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await availableOf(drone.id)).toBe(0);
    });

    it('422 for a missing resource, a bad quantity or an end before the start', async () => {
      const kit = await db.equipment({ name: 'Breadboard Kit' });
      const missing = await book(student1, { quantity: 1 });
      expect(missing.status).toBe(422);
      expectErrorBody(missing, 'VALIDATION_ERROR');
      expect((await book(student1, { resourceId: kit.id, quantity: 0 })).status).toBe(422);
      expect((await book(student1, { resourceId: 'abc', quantity: 1 })).status).toBe(422);
      const backwards = await book(student1, {
        resourceId: kit.id,
        quantity: 1,
        startDate: '2030-01-10',
        endDate: '2030-01-05',
      });
      expect(backwards.status).toBe(422);
    });

    it('quantity defaults to 1 when only the item is sent', async () => {
      const kit = await db.equipment({ name: 'Hot Plate Stirrer' });
      const res = await book(student1, { resourceId: kit.id });
      expect(res.status).toBe(201);
      expect(res.body.data.quantity).toBe(1);
      expect(await availableOf(kit.id)).toBe(4);
    });

    it('404 for an unknown resource', async () => {
      const res = await book(student1, { resourceId: UNKNOWN_ID });
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /bookings/mine', () => {
    it('401 without a token, 403 for staff', async () => {
      expect((await request(app).get('/api/v1/bookings/mine')).status).toBe(401);
      expect((await request(app).get('/api/v1/bookings/mine').set(bearer(staff1))).status).toBe(
        403,
      );
    });

    it('200 with only the caller’s own bookings', async () => {
      const me = await db.user({ username: 'student1' });
      const res = await request(app).get('/api/v1/bookings/mine').set(bearer(student1));
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data.every((loan) => loan.userId === me.id)).toBe(true);
    });
  });

  describe('GET /bookings (staff)', () => {
    it('200 for staff and admin with everyone’s bookings, 403 for a student', async () => {
      const staffRes = await request(app).get('/api/v1/bookings').set(bearer(staff1));
      expect(staffRes.status).toBe(200);
      expect(new Set(staffRes.body.data.map((l) => l.userId)).size).toBeGreaterThan(1);
      expect((await request(app).get('/api/v1/bookings').set(bearer(admin))).status).toBe(200);
      const studentRes = await request(app).get('/api/v1/bookings').set(bearer(student1));
      expect(studentRes.status).toBe(403);
    });
  });

  describe('PATCH /bookings/:id/status', () => {
    let loanId;
    let kitId;
    const setStatus = (token, id, status) =>
      request(app).patch(`/api/v1/bookings/${id}/status`).set(bearer(token)).send({ status });

    beforeAll(async () => {
      const kit = await db.equipment({ name: 'LCR Meter' });
      kitId = kit.id;
      const res = await request(app)
        .post('/api/v1/bookings')
        .set(bearer(student2))
        .send({ resourceId: kit.id, quantity: 2 });
      loanId = res.body.data.id;
    });

    it('403 for a student', async () => {
      expect((await setStatus(student2, loanId, 'confirmed')).status).toBe(403);
    });

    it('422 for a status that does not exist', async () => {
      const res = await setStatus(staff1, loanId, 'lost');
      expect(res.status).toBe(422);
      expectErrorBody(res, 'VALIDATION_ERROR');
    });

    it('409 when skipping a step (pending → completed)', async () => {
      const res = await setStatus(staff1, loanId, 'completed');
      expect(res.status).toBe(409);
      expectErrorBody(res, 'INVALID_TRANSITION');
    });

    it('200 moving forward (pending → confirmed → completed) and units come back once', async () => {
      expect(await availableOf(kitId)).toBe(2);
      const confirmed = await setStatus(staff1, loanId, 'CONFIRMED');
      expect(confirmed.status).toBe(200);
      expect(confirmed.body.data.status).toBe('confirmed');
      const completed = await setStatus(staff1, loanId, 'completed');
      expect(completed.status).toBe(200);
      expect(completed.body.data.status).toBe('completed');
      expect(await availableOf(kitId)).toBe(4);
    });

    it('409 moving backward (completed → pending)', async () => {
      const res = await setStatus(staff1, loanId, 'pending');
      expect(res.status).toBe(409);
      expect(await availableOf(kitId)).toBe(4);
    });

    it('404 for an unknown booking', async () => {
      expect((await setStatus(staff1, UNKNOWN_ID, 'confirmed')).status).toBe(404);
    });
  });

  describe('PATCH /bookings/:id/cancel', () => {
    it('the owner cancels (200) and gets the units back; another student gets 404', async () => {
      const kit = await db.equipment({ name: 'Vernier Caliper Set' });
      const created = await request(app)
        .post('/api/v1/bookings')
        .set(bearer(student1))
        .send({ resourceId: kit.id, quantity: 3 });
      const id = created.body.data.id;
      expect(await availableOf(kit.id)).toBe(17);

      const other = await request(app).patch(`/api/v1/bookings/${id}/cancel`).set(bearer(student2));
      expect(other.status).toBe(404);

      const own = await request(app).patch(`/api/v1/bookings/${id}/cancel`).set(bearer(student1));
      expect(own.status).toBe(200);
      expect(own.body.data.status).toBe('cancelled');
      expect(await availableOf(kit.id)).toBe(20);

      const again = await request(app).patch(`/api/v1/bookings/${id}/cancel`).set(bearer(student1));
      expect(again.status).toBe(409);
      expect(await availableOf(kit.id)).toBe(20);
    });
  });

  describe('GET /health and correlation ids', () => {
    it('200 healthy with dependency states', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        status: 'healthy',
        uptime: expect.any(Number),
        timestamp: expect.any(String),
        dependencies: { mongodb: 'up', redis: 'up' },
      });
    });

    it('echoes a valid x-correlation-id, makes one when missing, replaces an invalid one', async () => {
      const echoed = await request(app).get('/health').set('x-correlation-id', 'exam-28');
      expect(echoed.headers['x-correlation-id']).toBe('exam-28');

      const made = await request(app).get('/health');
      expect(made.headers['x-correlation-id']).toMatch(/^[0-9a-f-]{36}$/);

      const invalid = await request(app)
        .get('/health')
        .set('x-correlation-id', 'has spaces <script>');
      expect(invalid.headers['x-correlation-id']).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('an unknown route is 404 with the correlation id in the body', async () => {
      const res = await request(app).get('/nope').set('x-correlation-id', 'exam-28');
      expect(res.status).toBe(404);
      expect(res.body).toMatchObject({
        success: false,
        code: 'ROUTE_NOT_FOUND',
        correlationId: 'exam-28',
      });
    });
  });

  // Runs last: it reseeds the database the contract tests above used.
  describe('seed', () => {

    it('reset mode gives the same data when run twice', async () => {
      await seed();
      const counts = async () => [
        await Equipment.countDocuments(),
        await Loan.countDocuments(),
        await Equipment.countDocuments({ availableQuantity: 0 }),
      ];
      const first = await counts();
      await seed();
      expect(await counts()).toEqual(first);
      expect(first[0]).toBe(27);
    });

    it('refuses to wipe when NODE_ENV=production', async () => {
      const previous = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      try {
        await expect(seed()).rejects.toThrow(/production/);
      } finally {
        process.env.NODE_ENV = previous;
      }
      expect(await Equipment.countDocuments()).toBe(27);
    });

    it('insert-missing mode adds only what is missing and deletes nothing', async () => {
      await Equipment.deleteOne({ name: 'VR Headset' });
      const loans = await Loan.countDocuments();
      expect(await seed({ mode: 'insert-missing' })).toEqual({ users: 0, items: 1, loans: 0 });
      expect(await seed({ mode: 'insert-missing' })).toEqual({ users: 0, items: 0, loans: 0 });
      expect(await Equipment.countDocuments()).toBe(27);
      expect(await Loan.countDocuments()).toBe(loans);
    });

    it('insert-missing on an empty database gives one item with 0 left and one with 1', async () => {
      await Promise.all([User.deleteMany({}), Equipment.deleteMany({}), Loan.deleteMany({})]);
      expect(await seed({ mode: 'insert-missing' })).toEqual({ users: 8, items: 27, loans: 1 });
      const camera = await Equipment.findOne({ name: 'Thermal Camera' }).lean();
      const drone = await Equipment.findOne({ name: 'Quadcopter Drone Kit' }).lean();
      expect(camera).toMatchObject({ totalQuantity: 1, availableQuantity: 0 });
      expect(drone).toMatchObject({ totalQuantity: 1, availableQuantity: 1 });
      expect(await Loan.countDocuments({ equipment: camera._id, status: 'CONFIRMED' })).toBe(1);
      // A second run adds nothing.
      expect(await seed({ mode: 'insert-missing' })).toEqual({ users: 0, items: 0, loans: 0 });
    });
  });
});
