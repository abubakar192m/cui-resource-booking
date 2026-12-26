import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDb, disconnectDb } from '../src/config/db.js';
import { closeRedis, redis, waitForRedis } from '../src/config/redis.js';
import { ActivityLog, Equipment, Loan, User } from '../src/models/index.js';
import { DEMO_PASSWORD, seed } from '../src/seed.js';

export const app = createApp();
export const { Types } = mongoose;
export { ActivityLog, Equipment, Loan, redis };

// Plain-object lookups with an `id` string, for assertions.
const withId = (doc) => doc && { ...doc, id: String(doc._id) };
export const db = {
  user: (filter) => User.findOne(filter).lean().then(withId),
  equipment: (filter) => Equipment.findOne(filter).lean().then(withId),
  loan: (filter) => Loan.findOne(filter).lean().then(withId),
};

export const EMAILS = {
  admin: 'admin@cui.edu.pk',
  staff: 'staff@cui.edu.pk',
  student: 'student@cui.edu.pk',
  student2: 'student2@cui.edu.pk',
  student3: 'student3@cui.edu.pk',
};

export async function resetDatabase() {
  if (!(await waitForRedis(5000))) throw new Error('Redis must be running for the test suite');
  await connectDb();
  await redis.flushDb();
  return seed();
}

export async function teardown() {
  await disconnectDb();
  closeRedis();
}

export async function loginAs(role, target = app) {
  const res = await request(target)
    .post('/api/auth/login')
    .send({ email: EMAILS[role], password: DEMO_PASSWORD });
  if (res.status !== 200) throw new Error(`login failed for ${role}: ${res.status}`);
  return res.body.data.accessToken;
}

export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

const isoDay = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

export const loanDates = (startOffset = 1, lengthDays = 3) => ({
  startDate: isoDay(startOffset),
  endDate: isoDay(startOffset + lengthDays),
});

export async function createEquipment(staffToken, overrides = {}, target = app) {
  const res = await request(target)
    .post('/api/equipment')
    .set(bearer(staffToken))
    .send({ name: 'Test Item', category: 'Testing', totalQuantity: 5, ...overrides });
  if (res.status !== 201) throw new Error(`create equipment failed: ${JSON.stringify(res.body)}`);
  return res.body.data;
}

export async function availableOf(equipmentId) {
  const eq = await Equipment.findById(equipmentId).lean();
  return eq.availableQuantity;
}
