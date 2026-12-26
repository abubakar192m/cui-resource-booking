import request from 'supertest';
import { io as connect } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import { buildServer } from '../src/server.js';
import { bearer, loanDates, loginAs, db, resetDatabase, teardown } from './helpers.js';

const waitFor = (socket, event, timeout = 3000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), timeout);
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });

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

describe('realtime (Socket.IO)', () => {
  let server;
  let url;
  let http;
  const sockets = [];

  const open = (token) => {
    const socket = connect(url, {
      auth: token ? { token } : {},
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    sockets.push(socket);
    return socket;
  };

  const openConnected = async (token) => {
    const socket = open(token);
    await waitFor(socket, 'connect');
    return socket;
  };

  beforeAll(async () => {
    await resetDatabase();
    server = await buildServer();
    await new Promise((resolve) => server.httpServer.listen(0, resolve));
    url = `http://localhost:${server.httpServer.address().port}`;
    http = request(server.httpServer);
  });

  afterEach(() => {
    while (sockets.length) sockets.pop().disconnect();
  });

  afterAll(async () => {
    await server.close();
    await teardown();
  });

  it('#22 only the owning student receives loan:updated', async () => {
    const [tokenA, tokenB, staff] = await Promise.all([
      loginAs('student', server.httpServer),
      loginAs('student2', server.httpServer),
      loginAs('staff', server.httpServer),
    ]);
    const studentA = await openConnected(tokenA);
    const studentB = await openConnected(tokenB);
    const staffSocket = await openConnected(staff);

    const eq = await db.equipment({ name: 'Digital Multimeter' });
    const loan = await http
      .post(`/api/equipment/${eq.id}/loans`)
      .set(bearer(tokenA))
      .send({ quantity: 1, ...loanDates() })
      .expect(201);

    const aGets = waitFor(studentA, 'loan:updated');
    const staffGets = waitFor(staffSocket, 'loan:updated');
    const bGets = collect(studentB, 'loan:updated', 800);

    await http.patch(`/api/loans/${loan.body.data.id}/confirm`).set(bearer(staff)).expect(200);

    const payload = await aGets;
    expect(payload).toMatchObject({
      loanId: loan.body.data.id,
      status: 'confirmed',
      equipmentId: eq.id,
      equipmentName: 'Digital Multimeter',
      quantity: 1,
    });
    expect(payload.at).toBeTruthy();
    expect((await staffGets).loanId).toBe(loan.body.data.id);
    expect(await bGets).toHaveLength(0);
  });

  it('#23 every connected user receives availability:changed when a loan is created', async () => {
    const [tokenA, tokenB] = await Promise.all([
      loginAs('student', server.httpServer),
      loginAs('student2', server.httpServer),
    ]);
    const studentA = await openConnected(tokenA);
    const studentB = await openConnected(tokenB);

    const eq = await db.equipment({ name: 'Arduino Uno Kit' });
    const aGets = waitFor(studentA, 'availability:changed');
    const bGets = waitFor(studentB, 'availability:changed');
    const staffOnly = collect(studentB, 'loan:created', 800);

    await http
      .post(`/api/equipment/${eq.id}/loans`)
      .set(bearer(tokenA))
      .send({ quantity: 2, ...loanDates() })
      .expect(201);

    const expected = {
      equipmentId: eq.id,
      availableQuantity: eq.availableQuantity - 2,
      totalQuantity: eq.totalQuantity,
    };
    expect(await aGets).toMatchObject(expected);
    expect(await bGets).toMatchObject(expected);
    expect(await staffOnly).toHaveLength(0);
  });

  it('#24 a connection without a token is rejected', async () => {
    const socket = open(null);
    const err = await waitFor(socket, 'connect_error');
    expect(err.message).toBe('UNAUTHORIZED');
    expect(socket.connected).toBe(false);
  });

  it('a connection with an invalid token is rejected', async () => {
    const socket = open('not-a-real-jwt');
    const err = await waitFor(socket, 'connect_error');
    expect(err.message).toBe('UNAUTHORIZED');
  });

  it('a client cannot choose its own room: asking to join another user or staff does nothing', async () => {
    const owner = await loginAs('student');
    const other = await loginAs('student2');
    const ownerId = (await http.get('/api/auth/me').set(bearer(owner))).body.data.id;
    const spy = await openConnected(other);
    // The server has no join handler; rooms come only from the verified token.
    spy.emit('join', `user:${ownerId}`);
    spy.emit('join', 'staff');
    spy.emit('subscribe', { room: `user:${ownerId}` });

    const eq = await db.equipment({ name: 'Oscilloscope' });
    const created = collect(spy, 'loan:created', 800);
    const updated = collect(spy, 'loan:updated', 800);
    const loan = await http
      .post(`/api/equipment/${eq.id}/loans`)
      .set(bearer(owner))
      .send({ quantity: 1, ...loanDates() });
    expect(loan.status).toBe(201);
    await http.patch(`/api/loans/${loan.body.data.id}/cancel`).set(bearer(owner));
    expect(await created).toHaveLength(0);
    expect(await updated).toHaveLength(0);
  });
});
