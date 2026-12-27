import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import {
  app,
  availableOf,
  bearer,
  createEquipment,
  loanDates,
  loginAs,
  ActivityLog,
  db,
  resetDatabase,
  teardown,
} from './helpers.js';

describe('loan engine', () => {
  let student;
  let student2;
  let staff;
  let equipment;

  const requestLoan = (token, equipmentId, quantity, dates = loanDates()) =>
    request(app)
      .post(`/api/equipment/${equipmentId}/loans`)
      .set(bearer(token))
      .send({ quantity, ...dates, purpose: 'Lab work' });

  beforeAll(async () => {
    await resetDatabase();
    [student, student2, staff] = await Promise.all([
      loginAs('student'),
      loginAs('student2'),
      loginAs('staff'),
    ]);
    equipment = await createEquipment(staff, { name: 'Bench Multimeter', totalQuantity: 6 });
  });
  afterAll(teardown);

  it('#7 student books available units → 201 and stock is decremented', async () => {
    const res = await requestLoan(student, equipment.id, 2);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: 'pending',
      quantity: 2,
      equipmentId: equipment.id,
    });
    expect(await availableOf(equipment.id)).toBe(4);
  });

  it('#8 requesting more than available → 409 NOT_ENOUGH_UNITS with details', async () => {
    const res = await requestLoan(student, equipment.id, 5);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      success: false,
      code: 'NOT_ENOUGH_UNITS',
      message: 'Not enough units left',
      details: { availableQuantity: 4, requestedQuantity: 5 },
      correlationId: res.headers['x-correlation-id'],
    });
    expect(res.body.correlationId).toMatch(/^[\w.-]{1,64}$/);
    expect(await availableOf(equipment.id)).toBe(4);
  });

  it('validates quantity and dates', async () => {
    expect((await requestLoan(student, equipment.id, 0)).status).toBe(422);
    expect((await requestLoan(student, equipment.id, 51)).status).toBe(422);
    expect((await requestLoan(student, equipment.id, 1, loanDates(-3, 2))).status).toBe(422);
    expect((await requestLoan(student, equipment.id, 1, loanDates(1, 31))).status).toBe(422);
    const reversed = { startDate: loanDates(5).startDate, endDate: loanDates(2).startDate };
    expect((await requestLoan(student, equipment.id, 1, reversed)).status).toBe(422);
  });

  it('staff cannot create loans (403)', async () => {
    expect((await requestLoan(staff, equipment.id, 1)).status).toBe(403);
  });

  it('the loan always belongs to the authenticated student, whatever the body says', async () => {
    const other = await db.user({ email: 'student2@cui.edu.pk' });
    const res = await request(app)
      .post(`/api/equipment/${equipment.id}/loans`)
      .set(bearer(student))
      .send({ quantity: 1, ...loanDates(), userId: other.id });
    expect(res.status).toBe(201);
    const me = await request(app).get('/api/auth/me').set(bearer(student));
    expect(res.body.data.userId).toBe(me.body.data.id);
    await request(app).patch(`/api/loans/${res.body.data.id}/cancel`).set(bearer(student));
  });

  it('#11 student GET another student’s loan → 404', async () => {
    const theirs = await requestLoan(student2, equipment.id, 1);
    const res = await request(app).get(`/api/loans/${theirs.body.data.id}`).set(bearer(student));
    expect(res.status).toBe(404);
    const cancel = await request(app)
      .patch(`/api/loans/${theirs.body.data.id}/cancel`)
      .set(bearer(student));
    expect(cancel.status).toBe(404);
    const own = await request(app).get(`/api/loans/${theirs.body.data.id}`).set(bearer(student2));
    expect(own.status).toBe(200);
  });

  it('#12 student cancels own pending loan → 200 and units restored', async () => {
    const loan = (await requestLoan(student, equipment.id, 2)).body.data;
    const before = await availableOf(equipment.id);
    const res = await request(app).patch(`/api/loans/${loan.id}/cancel`).set(bearer(student));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('cancelled');
    expect(await availableOf(equipment.id)).toBe(before + 2);
  });

  it('#13 cancelling the same loan again → 409 INVALID_TRANSITION, no double release', async () => {
    const loan = (await requestLoan(student, equipment.id, 1)).body.data;
    await request(app).patch(`/api/loans/${loan.id}/cancel`).set(bearer(student)).expect(200);
    const afterFirst = await availableOf(equipment.id);

    const again = await request(app).patch(`/api/loans/${loan.id}/cancel`).set(bearer(student));
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('INVALID_TRANSITION');
    expect(await availableOf(equipment.id)).toBe(afterFirst);
  });

  it('parallel double-cancel releases units exactly once', async () => {
    const loan = (await requestLoan(student, equipment.id, 1)).body.data;
    const before = await availableOf(equipment.id);
    const results = await Promise.all([
      request(app).patch(`/api/loans/${loan.id}/cancel`).set(bearer(student)),
      request(app).patch(`/api/loans/${loan.id}/cancel`).set(bearer(staff)),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await availableOf(equipment.id)).toBe(before + 1);
  });

  it('#14 staff confirms a pending loan → 200 (stock unchanged); #15 completes it → units restored', async () => {
    const loan = (await requestLoan(student, equipment.id, 2)).body.data;
    const reserved = await availableOf(equipment.id);

    const confirm = await request(app).patch(`/api/loans/${loan.id}/confirm`).set(bearer(staff));
    expect(confirm.status).toBe(200);
    expect(confirm.body.data.status).toBe('confirmed');
    expect(await availableOf(equipment.id)).toBe(reserved);

    const complete = await request(app).patch(`/api/loans/${loan.id}/complete`).set(bearer(staff));
    expect(complete.status).toBe(200);
    expect(complete.body.data.status).toBe('completed');
    expect(await availableOf(equipment.id)).toBe(reserved + 2);
  });

  it('#16 confirming a cancelled loan → 409', async () => {
    const loan = (await requestLoan(student, equipment.id, 1)).body.data;
    await request(app).patch(`/api/loans/${loan.id}/cancel`).set(bearer(student)).expect(200);
    const res = await request(app).patch(`/api/loans/${loan.id}/confirm`).set(bearer(staff));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
  });

  it('#17 completing a pending loan → 409', async () => {
    const loan = (await requestLoan(student, equipment.id, 1)).body.data;
    const res = await request(app).patch(`/api/loans/${loan.id}/complete`).set(bearer(staff));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
  });

  it('#19 staff can list all loans and the loans of one equipment (nested URI)', async () => {
    const all = await request(app).get('/api/loans?status=pending').set(bearer(staff));
    expect(all.status).toBe(200);
    expect(all.body.data.every((l) => l.status === 'pending')).toBe(true);
    expect(all.body.meta.total).toBeGreaterThan(0);

    const nested = await request(app)
      .get(`/api/equipment/${equipment.id}/loans`)
      .set(bearer(staff));
    expect(nested.status).toBe(200);
    expect(nested.body.data.length).toBeGreaterThan(0);
    expect(nested.body.data.every((l) => l.equipmentId === equipment.id)).toBe(true);

    expect(
      (await request(app).get(`/api/equipment/${equipment.id}/loans`).set(bearer(student))).status,
    ).toBe(403);
  });

  it('/loans/me only returns the caller’s loans; design-sheet aliases work', async () => {
    const mine = await request(app).get('/api/loans/me').set(bearer(student));
    const me = await request(app).get('/api/auth/me').set(bearer(student));
    expect(mine.status).toBe(200);
    expect(mine.body.data.every((l) => l.userId === me.body.data.id)).toBe(true);

    const alias = await request(app).get('/api/bookings/my').set(bearer(student));
    expect(alias.body.data).toHaveLength(mine.body.data.length);

    const loan = (await requestLoan(student, equipment.id, 1)).body.data;
    const approve = await request(app).patch(`/api/bookings/${loan.id}/approve`).set(bearer(staff));
    expect(approve.status).toBe(200);
    expect(approve.body.data.status).toBe('confirmed');

    const availability = await request(app)
      .get(`/api/equipment/${equipment.id}/available`)
      .set(bearer(student));
    expect(availability.body.data).toEqual({
      equipmentId: equipment.id,
      availableQuantity: await availableOf(equipment.id),
      totalQuantity: 6,
    });
  });

  it('writes an activity log entry for every loan change', async () => {
    const actions = await ActivityLog.find({ entity: 'Loan' }, 'action').lean();
    const kinds = new Set(actions.map((a) => a.action));
    for (const action of ['LOAN_CREATED', 'LOAN_CONFIRMED', 'LOAN_COMPLETED', 'LOAN_CANCELLED']) {
      expect(kinds.has(action)).toBe(true);
    }
  });
});
