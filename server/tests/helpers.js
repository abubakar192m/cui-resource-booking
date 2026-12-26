import request from 'supertest';
import { DEMO_PASSWORD, seed } from '../prisma/seed.js';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { closeRedis, redis, waitForRedis } from '../src/config/redis.js';

export const app = createApp();
export { prisma, redis };

export const EMAILS = {
  admin: 'admin@cui.edu.pk',
  staff: 'staff@cui.edu.pk',
  student: 'student@cui.edu.pk',
  student2: 'student2@cui.edu.pk',
  student3: 'student3@cui.edu.pk',
};

export async function resetDatabase() {
  if (!(await waitForRedis(5000))) throw new Error('Redis must be running for the test suite');
  await redis.flushDb();
  return seed(prisma);
}

export async function teardown() {
  await prisma.$disconnect();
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
  const eq = await prisma.equipment.findUnique({ where: { id: equipmentId } });
  return eq.availableQuantity;
}
