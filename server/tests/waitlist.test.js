// Waitlist, overdue insights and reminders, against a real HTTP + Socket.IO server.
import request from 'supertest';
import { io as connect } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import { buildServer } from '../src/server.js';
import { WaitlistEntry } from '../src/models/index.js';
import { bearer, createEquipment, db, loginAs, resetDatabase, teardown } from './helpers.js';

const waitFor = (socket, event, timeout = 3000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), timeout);
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });

const DAY_MS = 86_400_000;
// Whole days late, counted up, as the API counts them (the seeded loan ends at 09:00 UTC, so the
// number changes during the day; it is computed, never hard-coded).
const lateDays = (endDate, at = Date.now()) => Math.ceil((at - new Date(endDate).getTime()) / DAY_MS);

const collect = (socket, event, ms) =>
  new Promise((resolve) => {
    const received = [];
    const handler = (payload) => received.push(payload);
    socket.on(event, handler);
    setTimeout(() => {
      socket.off(event, handler);
      resolve(received);
    }, ms);
  });

describe('waitlist and staff insights', () => {
  let server;
  let url;
  let http;
  let tokens;
  const sockets = [];

  const openConnected = async (token) => {
    const socket = connect(url, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    sockets.push(socket);
    await waitFor(socket, 'connect');
    return socket;
  };

  const join = (who, resourceId, quantity) =>
    http
      .post('/api/v1/waitlist')
      .set(bearer(tokens[who]))
      .send({ resourceId, ...(quantity && { quantity }) });

  const book = async (who, resourceId, quantity) => {
    const res = await http
      .post('/api/v1/bookings')
      .set(bearer(tokens[who]))
      .send({ resourceId, quantity });
    expect(res.status).toBe(201);
    return res.body.data;
  };

  const setStatus = (loanId, status) =>
    http.patch(`/api/v1/bookings/${loanId}/status`).set(bearer(tokens.staff)).send({ status });

  beforeAll(async () => {
    await resetDatabase();
    server = await buildServer();
    await new Promise((resolve) => server.httpServer.listen(0, resolve));
    url = `http://localhost:${server.httpServer.address().port}`;
    http = request(server.httpServer);
    const [student, student2, student3, staff] = await Promise.all(
      ['student', 'student2', 'student3', 'staff'].map((r) => loginAs(r, server.httpServer)),
    );
    tokens = { student, student2, student3, staff };
  });

  afterEach(() => {
    while (sockets.length) sockets.pop().disconnect();
  });

  afterAll(async () => {
    await server.close();
    await teardown();
  });

  describe('joining and leaving', () => {
    let camera;
    beforeAll(async () => {
      camera = await db.equipment({ name: 'Thermal Camera' });
    });

    it('201 with the place in the queue, in the order students joined', async () => {
      const first = await join('student2', camera.id);
      expect(first.status).toBe(201);
      expect(first.body.data).toMatchObject({
        equipmentId: camera.id,
        quantity: 1,
        position: 1,
        notifiedAt: null,
        equipment: { name: 'Thermal Camera', availableQuantity: 0, totalQuantity: 1 },
      });
      const second = await join('student3', camera.id);
      expect(second.status).toBe(201);
      expect(second.body.data.position).toBe(2);
    });

    it('200 when asking again: the place in the queue is kept', async () => {
      const again = await join('student2', camera.id, 1);
      expect(again.status).toBe(200);
      expect(again.body.data.position).toBe(1);
      expect(await WaitlistEntry.countDocuments({ equipment: camera.id })).toBe(2);
    });

    it('GET /waitlist/mine lists only the caller’s entries', async () => {
      const res = await http.get('/api/v1/waitlist/mine').set(bearer(tokens.student3));
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({ equipmentId: camera.id, position: 2 });
    });

    it('409 UNITS_AVAILABLE when the units are free now', async () => {
      const scope = await db.equipment({ name: 'Breadboard Kit' });
      const res = await join('student2', scope.id, 2);
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ code: 'UNITS_AVAILABLE', details: { availableQuantity: 30 } });
    });

    it('409 MORE_THAN_TOTAL for more units than the item has', async () => {
      const res = await join('student2', camera.id, 2);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('MORE_THAN_TOTAL');
    });

    it('404 for an unknown item, 422 for a bad id, 401 signed out, 403 for staff', async () => {
      expect((await join('student2', '0123456789abcdef01234567')).status).toBe(404);
      expect((await join('student2', 'not-an-id')).status).toBe(422);
      expect((await http.post('/api/v1/waitlist').send({ resourceId: camera.id })).status).toBe(401);
      expect((await join('staff', camera.id)).status).toBe(403);
    });

    it('DELETE leaves the queue (204), and the next one moves up; a second DELETE is 404', async () => {
      const extra = await join('student', camera.id);
      expect(extra.body.data.position).toBe(3);
      const leave = await http.delete(`/api/v1/waitlist/${camera.id}`).set(bearer(tokens.student3));
      expect(leave.status).toBe(204);
      const mine = await http.get('/api/v1/waitlist/mine').set(bearer(tokens.student));
      expect(mine.body.data[0].position).toBe(2);
      const again = await http.delete(`/api/v1/waitlist/${camera.id}`).set(bearer(tokens.student3));
      expect(again.status).toBe(404);
      await http.delete(`/api/v1/waitlist/${camera.id}`).set(bearer(tokens.student));
    });
  });

  describe('notifications', () => {
    it('returning the camera tells the first in line only, and booking it removes the entry', async () => {
      const camera = await db.equipment({ name: 'Thermal Camera' });
      await join('student3', camera.id); // second in line, behind student2
      const first = await openConnected(tokens.student2);
      const second = await openConnected(tokens.student3);
      const secondEvents = collect(second, 'waitlist:available', 600);

      const held = await db.loan({ equipment: camera._id, status: 'CONFIRMED' });
      const notice = waitFor(first, 'waitlist:available');
      expect((await setStatus(held.id, 'completed')).status).toBe(200);

      expect(await notice).toMatchObject({
        equipmentId: camera.id,
        equipmentName: 'Thermal Camera',
        quantity: 1,
        availableQuantity: 1,
      });
      expect(await secondEvents).toEqual([]);

      const mine = await http.get('/api/v1/waitlist/mine').set(bearer(tokens.student2));
      expect(mine.body.data[0].notifiedAt).toEqual(expect.any(String));

      await book('student2', camera.id, 1);
      expect(await WaitlistEntry.exists({ equipment: camera.id, notifiedAt: { $ne: null } })).toBeNull();
      expect(await WaitlistEntry.countDocuments({ equipment: camera.id })).toBe(1);
    });

    it('strict first-come order: one free unit does not skip a bigger request at the front', async () => {
      const item = await createEquipment(tokens.staff, { name: 'Waitlist Rig', totalQuantity: 3 });
      const small = await book('student', item.id, 1);
      const big = await book('student', item.id, 2);
      expect((await join('student2', item.id, 2)).status).toBe(201);
      expect((await join('student3', item.id, 1)).status).toBe(201);

      const a = await openConnected(tokens.student2);
      const b = await openConnected(tokens.student3);
      const early = Promise.all([collect(a, 'waitlist:available', 600), collect(b, 'waitlist:available', 600)]);
      expect((await setStatus(small.id, 'cancelled')).status).toBe(200);
      expect(await early).toEqual([[], []]);

      const both = Promise.all([waitFor(a, 'waitlist:available'), waitFor(b, 'waitlist:available')]);
      expect((await setStatus(big.id, 'cancelled')).status).toBe(200);
      const [toA, toB] = await both;
      expect(toA).toMatchObject({ quantity: 2, availableQuantity: 3 });
      expect(toB).toMatchObject({ quantity: 1, availableQuantity: 3 });
    });

    it('staff adding units tells the waiting student', async () => {
      const item = await createEquipment(tokens.staff, { name: 'Restock Rig', totalQuantity: 1 });
      await book('student', item.id, 1);
      expect((await join('student2', item.id, 1)).status).toBe(201);
      const socket = await openConnected(tokens.student2);
      const notice = waitFor(socket, 'waitlist:available');
      const res = await http
        .put(`/api/equipment/${item.id}`)
        .set(bearer(tokens.staff))
        .send({ totalQuantity: 2 });
      expect(res.status).toBe(200);
      expect(await notice).toMatchObject({ equipmentName: 'Restock Rig', availableQuantity: 1 });
    });
  });

  describe('GET /api/v1/insights', () => {
    it('403 for a student, 401 signed out', async () => {
      expect((await http.get('/api/v1/insights').set(bearer(tokens.student))).status).toBe(403);
      expect((await http.get('/api/v1/insights')).status).toBe(401);
    });

    it('200 with totals, eight weeks, top items, categories, overdue loans and the waitlist', async () => {
      const res = await http.get('/api/v1/insights').set(bearer(tokens.staff));
      expect(res.status).toBe(200);
      const data = res.body.data;
      expect(data.totals.overdue).toBe(1);
      expect(data.overdue).toHaveLength(1);
      expect(data.overdue[0].daysOverdue).toBe(lateDays(data.overdue[0].endDate, Date.parse(data.generatedAt)));
      expect(data.overdue[0].daysOverdue).toBeGreaterThanOrEqual(4);
      expect(data.overdue[0]).toMatchObject({
        overdue: true,
        status: 'confirmed',
        equipment: { name: 'Hot Air Rework Station' },
        user: { email: 'student3@cui.edu.pk' },
      });

      expect(data.weekly).toHaveLength(8);
      const loans = await request(server.httpServer)
        .get('/api/v1/bookings?pageSize=1')
        .set(bearer(tokens.staff));
      expect(data.weekly.reduce((sum, w) => sum + w.requests, 0)).toBe(loans.body.meta.total);
      const starts = data.weekly.map((w) => new Date(w.weekStart));
      starts.forEach((d) => expect(d.getUTCDay()).toBe(1));

      expect(data.topItems.length).toBeGreaterThan(0);
      expect(data.topItems.length).toBeLessThanOrEqual(5);
      expect(data.topItems[0]).toEqual(
        expect.objectContaining({ id: expect.any(String), name: expect.any(String), loans: expect.any(Number) }),
      );

      const totalUnits = data.categories.reduce((sum, c) => sum + c.total, 0);
      expect(data.utilization.total).toBe(totalUnits);
      data.categories.forEach((c) => {
        expect(c.ratio).toBeGreaterThanOrEqual(0);
        expect(c.ratio).toBeLessThanOrEqual(1);
      });

      expect(data.waitlist.map((w) => w.name)).toEqual(expect.arrayContaining(['Thermal Camera']));
    });
  });

  describe('POST /api/v1/bookings/:id/remind', () => {
    it('200 and a live loan:reminder to the owning student only', async () => {
      const overdue = await db.loan({ status: 'CONFIRMED', endDate: { $lt: new Date() } });
      const owner = await openConnected(tokens.student3);
      const other = await openConnected(tokens.student2);
      const otherEvents = collect(other, 'loan:reminder', 600);
      const reminder = waitFor(owner, 'loan:reminder');

      const res = await http.post(`/api/v1/bookings/${overdue.id}/remind`).set(bearer(tokens.staff));
      expect(res.status).toBe(200);
      const days = lateDays(overdue.endDate, Date.parse(res.body.data.remindedAt));
      expect(res.body.data).toMatchObject({ loanId: overdue.id, daysOverdue: days });
      expect(await reminder).toMatchObject({
        loanId: overdue.id,
        equipmentName: 'Hot Air Rework Station',
        daysOverdue: days,
      });
      expect(await otherEvents).toEqual([]);
    });

    it('409 NOT_OVERDUE for a loan still in time, 404 unknown, 403 for a student', async () => {
      const onTime = await db.loan({ status: 'PENDING' });
      const res = await http.post(`/api/v1/bookings/${onTime.id}/remind`).set(bearer(tokens.staff));
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('NOT_OVERDUE');
      expect(
        (await http.post('/api/v1/bookings/0123456789abcdef01234567/remind').set(bearer(tokens.staff))).status,
      ).toBe(404);
      expect((await http.post(`/api/v1/bookings/${onTime.id}/remind`).set(bearer(tokens.student))).status).toBe(403);
    });
  });
});
