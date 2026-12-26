import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import {
  app,
  availableOf,
  bearer,
  createEquipment,
  loanDates,
  loginAs,
  Equipment,
  Loan,
  Types,
  resetDatabase,
  teardown,
} from './helpers.js';

describe('concurrent loan requests', () => {
  let students;
  let staff;

  const requestLoan = (token, equipmentId, quantity) =>
    request(app)
      .post(`/api/equipment/${equipmentId}/loans`)
      .set(bearer(token))
      .send({ quantity, ...loanDates() });

  beforeAll(async () => {
    await resetDatabase();
    staff = await loginAs('staff');
    students = await Promise.all(['student', 'student2', 'student3'].map((r) => loginAs(r)));
  });
  afterAll(teardown);

  it('#9 two parallel requests of 3 with 5 left → exactly one 201, one 409, final available 2', async () => {
    const eq = await createEquipment(staff, { name: 'Race Item A', totalQuantity: 5 });
    const results = await Promise.all([
      requestLoan(students[0], eq.id, 3),
      requestLoan(students[1], eq.id, 3),
    ]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409).body.code).toBe('NOT_ENOUGH_UNITS');
    expect(await availableOf(eq.id)).toBe(2);
  });

  it('#10 ten parallel requests of 1 with 5 available → exactly 5 succeed, available 0', async () => {
    const eq = await createEquipment(staff, { name: 'Race Item B', totalQuantity: 5 });
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => requestLoan(students[i % students.length], eq.id, 1)),
    );
    const created = results.filter((r) => r.status === 201);
    const rejected = results.filter((r) => r.status === 409);
    expect(created).toHaveLength(5);
    expect(rejected).toHaveLength(5);
    expect(await availableOf(eq.id)).toBe(0);

    const [activeLoans] = await Loan.aggregate([
      {
        $match: { equipment: new Types.ObjectId(eq.id), status: { $in: ['PENDING', 'CONFIRMED'] } },
      },
      { $group: { _id: null, quantity: { $sum: '$quantity' } } },
    ]);
    expect(activeLoans.quantity).toBe(5);

    const listed = await request(app)
      .get('/api/equipment?search=Race Item B')
      .set(bearer(students[0]));
    expect(listed.body.data[0].availableQuantity).toBe(0);
  });

  it('the database itself refuses negative stock (collection validator)', async () => {
    const eq = await createEquipment(staff, { name: 'Race Item C', totalQuantity: 1 });
    await expect(
      Equipment.updateOne({ _id: eq.id }, { $set: { availableQuantity: -1 } }),
    ).rejects.toMatchObject({ code: 121 });
    await expect(
      Equipment.updateOne({ _id: eq.id }, { $set: { availableQuantity: 2 } }),
    ).rejects.toMatchObject({ code: 121 });
  });

  it('eight students race for the last unit → exactly one 201, seven 409 "Not enough units left"', async () => {
    const eq = await createEquipment(staff, { name: 'Last Unit Item', totalQuantity: 1 });
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => requestLoan(students[i % students.length], eq.id, 1)),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    const rejected = results.filter((r) => r.status === 409);
    expect(rejected).toHaveLength(7);
    for (const r of rejected) expect(r.body.message).toBe('Not enough units left');
    expect(await availableOf(eq.id)).toBe(0);
    expect(await Loan.countDocuments({ equipment: eq.id })).toBe(1);
  });

  it('if saving the loan fails after the units were taken, the units are given back', async () => {
    const eq = await createEquipment(staff, { name: 'Failing Insert Item', totalQuantity: 4 });
    const spy = jest.spyOn(Loan, 'create').mockRejectedValueOnce(new Error('simulated write failure'));
    try {
      const res = await requestLoan(students[0], eq.id, 3);
      expect(res.status).toBe(500);
      expect(typeof res.body.message).toBe('string');
    } finally {
      spy.mockRestore();
    }
    expect(await availableOf(eq.id)).toBe(4);
    expect(await Loan.countDocuments({ equipment: eq.id })).toBe(0);
    expect((await requestLoan(students[0], eq.id, 4)).status).toBe(201);
  });
});
